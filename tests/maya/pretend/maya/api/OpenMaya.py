from .. import cmds


class MPoint(tuple):
    def __new__(cls, x, y, z):
        return tuple.__new__(cls, (float(x), float(y), float(z)))


MVector, MPointArray = MPoint, list


class MSelectionList:
    def add(self, name):
        self.node = cmds.node(name)
        return self

    def getDependNode(self, i):
        assert i == 0
        return self.node


class MFnMesh:
    def create(self, points, counts, connects, uValues=None, vValues=None, parent=None):
        assert sum(counts) == len(connects) and min(counts) >= 3 and max(connects) < len(points) and min(connects) >= 0, 'a broken body'
        self.name = cmds.createNode('mesh', parent=cmds.path(parent))
        self.node = cmds.node(self.name)
        self.node.mesh = {'p': [c for p in points for c in p], 'n': list(counts), 'f': list(connects), 'angle': 0}
        return self.node

    def setName(self, name):
        self.node.name = name

    def setUVs(self, u, v):
        assert len(u) == len(v)
        self.node.mesh.update(u=list(u), v=list(v))

    def assignUVs(self, counts, ids):
        m = self.node.mesh
        assert list(counts) == m['n'] and len(ids) == len(m['f']) and max(ids) < len(m['u'])
        m['uvs'] = list(ids)

    def setVertexNormals(self, normals, which):
        assert len(normals) == len(which)
        self.node.mesh['up'] = True
