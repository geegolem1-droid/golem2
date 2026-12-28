const { app } = require('electron'); app.whenReady().then(() => console.log('up')); app.on('window-all-closed', () => {});
