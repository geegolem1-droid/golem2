import os


def initialize(name='python'):
    if os.environ.get('PRETEND_MAYA') == 'no licence':
        raise RuntimeError('Unable to initialize Maya: license was not obtained')


def uninitialize():
    pass
