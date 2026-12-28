"""Stands in for Maya's Render program: checks what it is told and leaves grey pictures, a few at a time."""
import os, sys, time

a = sys.argv[1:]
flags = dict(zip(a[0:-1:2], a[1:-1:2]))
assert set(flags) == {'-r', '-proj', '-rd', '-im', '-fnc', '-pad', '-s', '-e', '-b', '-x', '-y', '-cam'} and flags['-r'] == 'hw2' and os.path.isfile(a[-1]), a
if os.environ.get('PRETEND_RENDER') == 'fails':
    print('Error: no graphics')
    sys.exit(1)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pretend'))
from maya.cmds import picture
for n in range(int(flags['-s']), int(flags['-e']) + 1):
    with open(os.path.join(flags['-rd'], '%s.%05d.png' % (flags['-im'], n)), 'wb') as f:
        f.write(picture(int(flags['-x']), int(flags['-y']), (118, 118, 118)))
    time.sleep(0.01)
