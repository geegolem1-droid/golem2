using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Threading;
using System.Threading.Tasks;
using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.Advertisement;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Devices.Bluetooth.Rfcomm;
using Windows.Devices.Enumeration;
using Windows.Devices.Radios;
using Windows.Networking.Sockets;

namespace Golem.Phone
{
    // Windows' own Bluetooth, only its public parts. It never searches for phones. It uses one that the owner paired in Windows, asks for the other half of that same phone, and takes one out of Windows only when the owner presses for it.
    internal sealed class RadioWindows : IRadio
    {
        private static readonly Guid Mas = Short(0x1132), Mns = Short(0x1133), Pse = Short(0x112F); private RfcommServiceProvider provider; private StreamSocketListener listener;
        private BluetoothLEDevice le; private GattSession gatt; private GattDeviceService service; private GattCharacteristic control, source, data; private int round; private BluetoothLEAdvertisementPublisher invite; private GattServiceProvider door; private DeviceWatcher came; private readonly Dictionary<string, string> near = new Dictionary<string, string>();
        private static Guid Short(int n) { return new Guid(n, 0, 0x1000, 0x80, 0, 0, 0x80, 0x5F, 0x9B, 0x34, 0xFB); }
        private static T Get<T>(Windows.Foundation.IAsyncOperation<T> op, int ms = 20000) { var t = op.AsTask(); if (!t.Wait(ms)) { op.Cancel(); throw new TimeoutException("Windows Bluetooth did not answer in time."); } return t.Result; }
        private static void Do(Windows.Foundation.IAsyncAction op, int ms = 20000) { var t = op.AsTask(); if (!t.Wait(ms)) { op.Cancel(); throw new TimeoutException("Windows Bluetooth did not answer in time."); } }

        public string State() { var a = Get(BluetoothAdapter.GetDefaultAsync()); if (a == null) return "none"; var r = Get(a.GetRadioAsync()); return r != null && r.State == RadioState.On ? "on" : "off"; }
        private static bool Named(string n) { return (n ?? "").IndexOf("iphone", StringComparison.OrdinalIgnoreCase) >= 0; }
        // The Low Energy halves that Windows has paired: name and address. An iPhone's real address is the same in both halves.
        private static List<KeyValuePair<string, ulong>> Lows()
        {
            var r = new List<KeyValuePair<string, ulong>>(); foreach (var i in Get(DeviceInformation.FindAllAsync(BluetoothLEDevice.GetDeviceSelectorFromPairingState(true)))) try { using (var d = Get(BluetoothLEDevice.FromIdAsync(i.Id))) r.Add(new KeyValuePair<string, ulong>(i.Name, d == null ? 0 : d.BluetoothAddress)); } catch (Exception) { /* cannot be opened right now */ } return r;
        }
        public List<Device> Phones()
        {
            var r = new List<Device>(); var lows = Lows();
            foreach (var i in Get(DeviceInformation.FindAllAsync(BluetoothDevice.GetDeviceSelectorFromPairingState(true))))
                try { using (var d = Get(BluetoothDevice.FromIdAsync(i.Id))) if (d != null) { var c = d.ClassOfDevice; ulong at = d.BluetoothAddress; r.Add(new Device { Id = i.Id, Name = i.Name, Connected = d.ConnectionStatus == BluetoothConnectionStatus.Connected, IsPhone = c.MajorClass == BluetoothMajorClass.Phone || Named(i.Name), Low = lows.Any(l => l.Value == at || l.Key == i.Name), Kind = c.MajorClass + "/" + c.MinorClass }); } } catch (Exception) { /* a device that Windows cannot open right now */ }
            // An iPhone that came in through the door has only the Low Energy half at first.
            foreach (var i in Get(DeviceInformation.FindAllAsync(BluetoothLEDevice.GetDeviceSelectorFromPairingState(true)))) if (!r.Any(x => x.Name == i.Name)) try { using (var d = Get(BluetoothLEDevice.FromIdAsync(i.Id))) if (d != null) { var a = d.Appearance; r.Add(new Device { Id = i.Id, Name = i.Name, Connected = d.ConnectionStatus == BluetoothConnectionStatus.Connected, IsPhone = Named(i.Name) || a != null && a.Category == BluetoothLEAppearanceCategories.Phone, Classic = false, Low = true, Kind = "Low Energy " + (a == null ? 0 : a.Category) }); } } catch (Exception) { /* a device that Windows cannot open right now */ }
            return r;
        }
        private static bool IsLow(string id) { return id.StartsWith("BluetoothLE#", StringComparison.OrdinalIgnoreCase); }
        // 111F calls, 112F contacts, 1132 messages, 110A music. Other makers' numbers only count.
        public string Offers(string id)
        {
            using (var d = Get(BluetoothDevice.FromIdAsync(id)))
            {
                if (d == null) return "Windows cannot open it"; var a = Get(d.GetRfcommServicesAsync(BluetoothCacheMode.Uncached), 40000); if (a.Error != BluetoothError.Success) return "not reached (" + a.Error + ")"; int other = 0; var known = new List<string>();
                foreach (var s in a.Services) using (s) { var u = s.ServiceId.Uuid.ToString("D").ToUpperInvariant(); if (u.EndsWith("-0000-1000-8000-00805F9B34FB")) known.Add(u.Substring(4, 4)); else other++; } return string.Join(" ", known.OrderBy(x => x)) + (other > 0 ? " and " + other + " of its own" : "") + (known.Count + other == 0 ? "nothing" : "");
            }
        }
        private static void Who(string id, out string name, out ulong at)
        {
            if (IsLow(id)) using (var d = Get(BluetoothLEDevice.FromIdAsync(id))) { if (d == null) throw new IOException("Windows cannot open this phone."); name = d.Name; at = d.BluetoothAddress; } else using (var d = Get(BluetoothDevice.FromIdAsync(id))) { if (d == null) throw new IOException("Windows cannot open this phone."); name = d.Name; at = d.BluetoothAddress; }
        }
        // Asks for the half that is missing. When both screens show a number, the owner says whether it is the same.
        public void Complete(string id, Func<string, bool> same, Action<string> log)
        {
            string name; ulong at; Who(id, out name, out at); DeviceInformation other = null; if (IsLow(id)) { var d = Get(BluetoothDevice.FromBluetoothAddressAsync(at)); if (d != null) other = d.DeviceInformation; } else { List<string> ids; lock (near) ids = near.Where(x => x.Value == name || Named(x.Value)).Select(x => x.Key).ToList(); var d = ids.Count > 0 ? Get(BluetoothLEDevice.FromIdAsync(ids[0])) : Get(BluetoothLEDevice.FromBluetoothAddressAsync(at)); if (d != null) other = d.DeviceInformation; }
            if (other == null) throw new IOException("Windows does not see the other half."); if (other.Pairing.IsPaired) { log("The other half is paired already."); return; } var c = other.Pairing.Custom;
            Windows.Foundation.TypedEventHandler<DeviceInformationCustomPairing, DevicePairingRequestedEventArgs> asked = (_, e) => { var wait = e.GetDeferral(); try { if (e.PairingKind == DevicePairingKinds.ConfirmOnly || same(e.Pin)) e.Accept(); } finally { wait.Complete(); } };
            c.PairingRequested += asked; try { var r = Get(c.PairAsync(DevicePairingKinds.ConfirmOnly | DevicePairingKinds.ConfirmPinMatch, DevicePairingProtectionLevel.Encryption), 90000); log("Pairing the other half: " + r.Status); } finally { c.PairingRequested -= asked; }
        }
        public int Unpair(string id, Action<string> log)
        {
            string name; ulong at; Who(id, out name, out at); StopNotes(); int n = 0;
            foreach (var i in Get(DeviceInformation.FindAllAsync(BluetoothLEDevice.GetDeviceSelectorFromPairingState(true)))) { bool same = i.Name == name; if (!same) try { using (var d = Get(BluetoothLEDevice.FromIdAsync(i.Id))) same = d != null && d.BluetoothAddress == at; } catch (Exception) { /* not this one */ } if (same) { var r = Get(i.Pairing.UnpairAsync(), 30000); log("Removed the Low Energy half: " + r.Status); if (r.Status == DeviceUnpairingResultStatus.Unpaired) n++; } }
            foreach (var i in Get(DeviceInformation.FindAllAsync(BluetoothDevice.GetDeviceSelectorFromPairingState(true)))) if (i.Id == id) { var r = Get(i.Pairing.UnpairAsync(), 30000); log("Removed the ordinary half: " + r.Status); if (r.Status == DeviceUnpairingResultStatus.Unpaired) n++; } return n;
        }
        // The record that tells the phone where to bring its news: name, "messages, version 1.4", and what this side understands.
        public void ListenForNews(Action<Stream> came, Action<string> log)
        {
            provider = Get(RfcommServiceProvider.CreateAsync(RfcommServiceId.FromUuid(Mns))); listener = new StreamSocketListener();
            listener.ConnectionReceived += (_, e) => { var s = e.Socket; Task.Run(() => { using (s) came(new Pipe(s.InputStream.AsStreamForRead(0), s.OutputStream.AsStreamForWrite(0))); }); };
            Do(listener.BindServiceNameAsync(provider.ServiceId.AsString(), SocketProtectionLevel.BluetoothEncryptionWithAuthentication));
            provider.SdpRawAttributes[0x0009] = new byte[] { 0x35, 0x08, 0x35, 0x06, 0x19, 0x11, 0x34, 0x09, 0x01, 0x04 }.AsBuffer(); provider.SdpRawAttributes[0x0317] = new byte[] { 0x0A, 0, 0, 0, 0x7F }.AsBuffer();
            var name = System.Text.Encoding.ASCII.GetBytes("Golem messages"); provider.SdpRawAttributes[0x0100] = new byte[] { 0x25, (byte)name.Length }.Concat(name).ToArray().AsBuffer(); provider.StartAdvertising(listener);
        }
        // Two radio messages. The first one can be answered: it opens a door on this PC, so that the phone can come in over Low Energy and be paired with that half too. Behind the door is one line of text, only for paired devices.
        // The second says "I am looking for Apple's notification service". Accessories do the same, and iPhones show their switches for messages to those.
        public void Invite(Action<string> log)
        {
            try { var a = Get(BluetoothAdapter.GetDefaultAsync()); if (a != null) log("This PC's Bluetooth: Low Energy " + (a.IsLowEnergySupported ? "yes" : "no") + ", can be reached " + (a.IsPeripheralRoleSupported ? "yes" : "no") + ", safe pairing " + (a.AreLowEnergySecureConnectionsSupported ? "yes" : "no")); } catch (Exception e) { log("This PC's Bluetooth: " + e.Message); }
            try
            {
                var made = Get(GattServiceProvider.CreateAsync(new Guid("6f1d2c50-3b7e-4c61-9a52-0b8f5e7d9a10"))); if (made.Error != BluetoothError.Success) throw new IOException(made.Error.ToString()); door = made.ServiceProvider;
                Get(door.Service.CreateCharacteristicAsync(new Guid("6f1d2c51-3b7e-4c61-9a52-0b8f5e7d9a10"), new GattLocalCharacteristicParameters { CharacteristicProperties = GattCharacteristicProperties.Read, ReadProtectionLevel = GattProtectionLevel.EncryptionRequired, StaticValue = System.Text.Encoding.ASCII.GetBytes("Golem").AsBuffer() }));
                door.AdvertisementStatusChanged += (_, e) => log("Open for Low Energy: " + e.Status + (e.Error == BluetoothError.Success ? "" : ", " + e.Error)); door.StartAdvertising(new GattServiceProviderAdvertisingParameters { IsConnectable = true, IsDiscoverable = true });
            }
            catch (Exception e) { log("This PC cannot be reached over Low Energy: " + e.Message); }
            try { var a = new BluetoothLEAdvertisement(); a.DataSections.Add(new BluetoothLEAdvertisementDataSection(BluetoothLEAdvertisementDataTypes.ServiceSolicitation128BitUuids, new byte[] { 0xD0, 0x00, 0x2D, 0x12, 0x1E, 0x4B, 0x0F, 0xA4, 0x99, 0x4E, 0xCE, 0xB5, 0x31, 0xF4, 0x05, 0x79 }.AsBuffer())); invite = new BluetoothLEAdvertisementPublisher(a); invite.StatusChanged += (_, e) => log("Asking for notifications by radio: " + e.Status + (e.Error == BluetoothError.Success ? "" : ", " + e.Error)); invite.Start(); } catch (Exception e) { log("Asking for notifications by radio: " + e.Message); }
            try { came = DeviceInformation.CreateWatcher(BluetoothLEDevice.GetDeviceSelectorFromConnectionStatus(BluetoothConnectionStatus.Connected)); came.Added += (_, i) => { lock (near) near[i.Id] = i.Name; log("Connected over Low Energy: " + (Named(i.Name) ? "an iPhone" : i.Name == "" ? "a device without a name" : "another device") + (i.Pairing.IsPaired ? ", paired" : ", not paired")); }; came.Removed += (_, i) => { lock (near) near.Remove(i.Id); }; came.Updated += (_, i) => { }; came.Start(); } catch (Exception e) { log("Watching for Low Energy: " + e.Message); }
        }
        public Line OpenMessages(string id)
        {
            var d = Get(BluetoothDevice.FromIdAsync(id)); if (d == null) throw new IOException("Windows cannot open this phone."); var found = Get(d.GetRfcommServicesForIdAsync(RfcommServiceId.FromUuid(Mas), BluetoothCacheMode.Uncached), 40000);
            if (found.Error != BluetoothError.Success) { d.Dispose(); throw new IOException("The phone cannot be reached over Bluetooth (" + found.Error + ")."); } if (found.Services.Count == 0) { d.Dispose(); throw new IOException("The phone does not offer its messages to this PC."); }
            var s = found.Services[0]; uint can = 0; string about = "";
            try { var raw = Get(s.GetSdpRawAttributesAsync()); if (raw.ContainsKey(0x0317)) { var b = raw[0x0317].ToArray(); if (b.Length == 5 && b[0] == 0x0A) can = (uint)(b[1] << 24 | b[2] << 16 | b[3] << 8 | b[4]); } if (raw.ContainsKey(0x0009)) { var v = raw[0x0009].ToArray(); if (v.Length >= 2) about = "Version " + v[v.Length - 2] + "." + v[v.Length - 1] + ", "; } about += "features 0x" + can.ToString("X"); } catch (Exception e) { about = "Its record could not be read: " + e.Message; }
            var sock = new StreamSocket(); try { Do(sock.ConnectAsync(s.ConnectionHostName, s.ConnectionServiceName, SocketProtectionLevel.BluetoothEncryptionWithAuthentication), 40000); } catch (Exception) { sock.Dispose(); s.Dispose(); d.Dispose(); throw; }
            return new Line { Stream = new Pipe(sock.InputStream.AsStreamForRead(0), sock.OutputStream.AsStreamForWrite(0)), Owner = new All(sock, s, d), AsksFeatures = (can & 0x80000) != 0, About = about };
        }
        public Line OpenContacts(string id)
        {
            var d = Get(BluetoothDevice.FromIdAsync(id)); if (d == null) throw new IOException("Windows cannot open this phone."); var found = Get(d.GetRfcommServicesForIdAsync(RfcommServiceId.FromUuid(Pse), BluetoothCacheMode.Uncached), 40000);
            if (found.Error != BluetoothError.Success) { d.Dispose(); throw new IOException("The phone cannot be reached over Bluetooth (" + found.Error + ")."); } if (found.Services.Count == 0) { d.Dispose(); throw new IOException("The phone does not share its contacts with this PC."); }
            var s = found.Services[0]; uint can = 0;
            try { var raw = Get(s.GetSdpRawAttributesAsync()); if (raw.ContainsKey(0x0317)) { var b = raw[0x0317].ToArray(); if (b.Length == 5 && b[0] == 0x0A) can = (uint)(b[1] << 24 | b[2] << 16 | b[3] << 8 | b[4]); } } catch (Exception) { /* optional */ }
            var sock = new StreamSocket(); try { Do(sock.ConnectAsync(s.ConnectionHostName, s.ConnectionServiceName, SocketProtectionLevel.BluetoothEncryptionWithAuthentication), 40000); } catch (Exception) { sock.Dispose(); s.Dispose(); d.Dispose(); throw; }
            return new Line { Stream = new Pipe(sock.InputStream.AsStreamForRead(0), sock.OutputStream.AsStreamForWrite(0)), Owner = new All(sock, s, d), AsksFeatures = can != 0 };
        }
        // Notifications come over Bluetooth's other half, Low Energy. The phone is the same, but Windows keeps it as a second device.
        public void StartNotes(string id, Action<byte[]> onSource, Action<byte[]> onData, Action ready, Action<string> log)
        {
            StopNotes(); int mine = ++round; string name; ulong address; using (var d = Get(BluetoothDevice.FromIdAsync(id))) { if (d == null) throw new IOException("Windows cannot open this phone."); name = d.Name; address = d.BluetoothAddress; }
            foreach (var i in Get(DeviceInformation.FindAllAsync(BluetoothLEDevice.GetDeviceSelectorFromPairingState(true)))) { if (i.Name != name) continue; le = Get(BluetoothLEDevice.FromIdAsync(i.Id)); if (le != null) break; }
            if (le == null) le = Get(BluetoothLEDevice.FromBluetoothAddressAsync(address));
            if (le == null) { List<string> ids; lock (near) ids = near.Where(x => x.Value == name || Named(x.Value)).Select(x => x.Key).ToList(); foreach (var x in ids) { le = Get(BluetoothLEDevice.FromIdAsync(x)); if (le != null) break; } } // it came in by itself, through the door
            if (le == null) throw new IOException("Windows has no Low Energy connection to this phone, so its notifications cannot come in.");
            if (!le.DeviceInformation.Pairing.IsPaired) { log("The Low Energy half is not paired yet. Asking for it."); var r = Get(le.DeviceInformation.Pairing.PairAsync(DevicePairingProtectionLevel.Encryption), 60000); log("Pairing the Low Energy half: " + r.Status); }
            gatt = Get(GattSession.FromDeviceIdAsync(le.BluetoothDeviceId)); gatt.MaintainConnection = true;
            Action hook = () =>
            {
                var r = Get(le.GetGattServicesForUuidAsync(Notes.Service, BluetoothCacheMode.Uncached), 30000); if (r.Status != GattCommunicationStatus.Success || r.Services.Count == 0) throw new IOException("The phone does not share its notifications with this PC (" + r.Status + ").");
                service = r.Services[0]; data = One(Notes.Data); control = One(Notes.Control); source = One(Notes.Source); data.ValueChanged += (_, e) => onData(e.CharacteristicValue.ToArray()); source.ValueChanged += (_, e) => onSource(e.CharacteristicValue.ToArray()); Subscribe(data); Subscribe(source); ready();
            };
            hook(); le.ConnectionStatusChanged += (d, _) => { if (mine != round) return; log("Notifications: " + d.ConnectionStatus); if (d.ConnectionStatus == BluetoothConnectionStatus.Connected) Task.Run(() => { try { Thread.Sleep(1500); if (mine == round) hook(); } catch (Exception e) { log("Notifications did not come back: " + e.Message); } }); };
        }
        private GattCharacteristic One(Guid id) { var r = Get(service.GetCharacteristicsForUuidAsync(id, BluetoothCacheMode.Uncached)); if (r.Status != GattCommunicationStatus.Success || r.Characteristics.Count == 0) throw new IOException("A part of the notifications is missing (" + r.Status + ")."); var c = r.Characteristics[0]; c.ProtectionLevel = GattProtectionLevel.EncryptionRequired; return c; }
        private static void Subscribe(GattCharacteristic c) { var s = Get(c.WriteClientCharacteristicConfigurationDescriptorAsync(GattClientCharacteristicConfigurationDescriptorValue.Notify)); if (s != GattCommunicationStatus.Success) throw new IOException("The phone did not start its notifications (" + s + ")."); }
        public void WriteNotes(byte[] ask) { var c = control; if (c == null) throw new IOException("Notifications are not connected."); var s = Get(c.WriteValueAsync(ask.AsBuffer(), GattWriteOption.WriteWithResponse)); if (s != GattCommunicationStatus.Success) throw new IOException("Not allowed yet (" + s + ")."); }
        private void StopNotes() { round++; control = source = data = null; if (service != null) { service.Dispose(); service = null; } if (gatt != null) { gatt.Dispose(); gatt = null; } if (le != null) { le.Dispose(); le = null; } }
        public void Dispose() { StopNotes(); try { if (invite != null) invite.Stop(); } catch (Exception) { /* closing anyway */ } try { if (door != null) door.StopAdvertising(); } catch (Exception) { /* closing anyway */ } try { if (came != null) came.Stop(); } catch (Exception) { /* closing anyway */ } try { if (provider != null) provider.StopAdvertising(); } catch (Exception) { /* closing anyway */ } if (listener != null) listener.Dispose(); }

        private sealed class All : IDisposable { private readonly IDisposable[] all; public All(params IDisposable[] all) { this.all = all; } public void Dispose() { foreach (var x in all) try { x.Dispose(); } catch (Exception) { /* closed by the phone */ } } }
        // Reading and writing are two streams in Windows; the protocol wants one.
        private sealed class Pipe : Stream
        {
            private readonly Stream i, o; public Pipe(Stream i, Stream o) { this.i = i; this.o = o; }
            public override bool CanRead { get { return true; } } public override bool CanWrite { get { return true; } } public override bool CanSeek { get { return false; } } public override long Length { get { throw new NotSupportedException(); } } public override long Position { get { throw new NotSupportedException(); } set { throw new NotSupportedException(); } }
            public override int Read(byte[] b, int at, int n) { return i.Read(b, at, n); } public override void Write(byte[] b, int at, int n) { o.Write(b, at, n); } public override void Flush() { o.Flush(); } public override long Seek(long a, SeekOrigin b) { throw new NotSupportedException(); } public override void SetLength(long v) { throw new NotSupportedException(); }
        }
    }
}
