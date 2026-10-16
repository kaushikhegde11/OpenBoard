import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Background, Controls, Handle, Panel, Position, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowsInLineVertical, ArrowsOutLineVertical, FolderSimple, Image as ImageIcon, Minus, Plus } from '@phosphor-icons/react';
import { hierarchy, tree } from 'd3-hierarchy';
import { ITEM_MIME, isItemDrag, readDraggedItems, thumbUrl } from '../api.js';
import { UNTAGGED, childMap, descendants, tagCounts } from '../tags.js';
import { cls, useStored, useStoredSet } from '../hooks.js';
import InlineEdit from '../components/InlineEdit.jsx';

const COL = 250; // horizontal distance between levels
const TAG_H = 36;
const THUMB = 56;
const GALLERY_MAX = 6;
const galleryHeight = (n) => {
  const rows = Math.ceil(Math.min(n, GALLERY_MAX) / 3);
  return rows * THUMB + (rows - 1) * 4 + 16;
};
const sizeOf = (n) => (n.kind === 'gallery' ? galleryHeight(n.items.length) : TAG_H);

// Leave room for the floating view dock and map controls at the top.
const FIT_PADDING = { top: '120px', right: '32px', bottom: '56px', left: '32px' };

const Ctx = createContext(null);

function useItemDrop(tagId) {
  const { onDropItems } = useContext(Ctx);
  const [over, setOver] = useState(false);
  if (!tagId) return [false, {}];
  return [
    over,
    {
      onDragOver: (e) => { if (isItemDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true); } },
      onDragLeave: () => setOver(false),
      onDrop: (e) => { e.preventDefault(); setOver(false); onDropItems(tagId, readDraggedItems(e)); },
    },
  ];
}

function RootNode({ data }) {
  const ctx = useContext(Ctx);
  return (
    <div className={cls('mm-node', 'mm-root', ctx.dropTarget === 'root' && 'drop')}>
      <span className="mm-label">{data.label}</span>
      <span className="mm-count">{data.count}</span>
      <button className="nodrag mm-btn" title="New top-level tag" aria-label="New top-level tag" onClick={() => ctx.onAddChild(null)}><Plus size={12} weight="bold" /></button>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

function TagNode({ id, data }) {
  const ctx = useContext(Ctx);
  const [over, drop] = useItemDrop(id);
  const editing = ctx.editing === id;
  return (
    <div
      className={cls('mm-node', 'mm-tag', ctx.active.has(id) && 'active', (over || ctx.dropTarget === id) && 'drop')}
      style={{ '--c': data.color }}
      onClick={() => ctx.onFilter(id)}
      onDoubleClick={() => ctx.setEditing(id)}
      {...drop}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <i className="dot static" />
      {editing ? (
        <InlineEdit value={data.name} onDone={(name) => { ctx.setEditing(null); if (name && name !== data.name) ctx.onRename(id, name); }} />
      ) : (
        <span className="mm-label">{data.name}</span>
      )}
      <span className="mm-count">{data.count || ''}</span>
      {data.childCount > 0 && (
        <button className="nodrag mm-btn" title={data.collapsed ? 'Expand' : 'Collapse'} onClick={(e) => { e.stopPropagation(); ctx.onToggle(id); }}>
          {data.collapsed ? data.childCount : <Minus size={12} weight="bold" />}
        </button>
      )}
      <button className="nodrag mm-btn" title="Add child tag" aria-label={`Add tag inside ${data.name}`} onClick={(e) => { e.stopPropagation(); ctx.onAddChild(id); }}><Plus size={12} weight="bold" /></button>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

function UntaggedNode({ data }) {
  const ctx = useContext(Ctx);
  return (
    <div className={cls('mm-node', 'mm-tag', 'mm-untagged', data.kind === 'untagged' && ctx.active.has(UNTAGGED) && 'active')} onClick={() => data.kind === 'untagged' && ctx.onFilter(UNTAGGED)}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <span className="mm-label">{data.kind === 'untagged' ? data.label || 'Untagged' : 'Not in a folder'}</span>
      <span className="mm-count">{data.count}</span>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

function FolderNode({ id, data }) {
  const ctx = useContext(Ctx);
  const [over, setOver] = useState(false);
  const editing = ctx.editing === id;
  return (
    <div
      className={cls('mm-node', 'mm-tag', 'mm-folder', ctx.activeFolders.has(id) && 'active', over && 'drop')}
      onClick={() => ctx.onFilterFolder(id)}
      onDoubleClick={() => ctx.setEditing(id)}
      onDragOver={(e) => { if (isItemDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); ctx.onDropFolder(id, readDraggedItems(e), e.altKey); }}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <FolderSimple size={14} weight={ctx.activeFolders.has(id) ? 'fill' : 'regular'} aria-hidden />
      {editing ? (
        <InlineEdit value={data.name} onDone={(name) => { ctx.setEditing(null); if (name && name !== data.name) ctx.onRenameFolder(id, name); }} />
      ) : (
        <span className="mm-label">{data.name}</span>
      )}
      <span className="mm-count">{data.count || ''}</span>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

function GalleryNode({ data }) {
  const ctx = useContext(Ctx);
  const shown = data.items.slice(0, GALLERY_MAX);
  const extra = data.items.length - shown.length;
  return (
    <div className="mm-gallery" style={{ height: galleryHeight(data.items.length), '--cols': Math.min(3, shown.length) }} onClick={() => data.open && ctx.onOpen(data.open, data.tagId)} title={data.open ? 'Open in grid' : undefined}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      {shown.map((it, i) => (
        <div key={it.id} className="mm-thumb">
          <img
            className="nodrag nopan"
            src={thumbUrl(it)}
            alt={it.id}
            loading="lazy"
            draggable
            onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData(ITEM_MIME, JSON.stringify([it.id])); e.dataTransfer.effectAllowed = 'copy'; }}
          />
          {extra > 0 && i === shown.length - 1 && <span className="mm-more">+{extra}</span>}
        </div>
      ))}
    </div>
  );
}

const nodeTypes = { root: RootNode, tag: TagNode, untagged: UntaggedNode, nofolder: UntaggedNode, folder: FolderNode, gallery: GalleryNode };

function folderTree(data, items, showImages) {
  const { folders } = data;
  const members = new Map();
  const loose = [];
  for (const it of items) {
    const valid = (it.folders || []).filter((f) => folders[f]);
    if (!valid.length) loose.push(it);
    for (const f of valid) {
      if (!members.has(f)) members.set(f, []);
      members.get(f).push(it);
    }
  }
  const kids = Object.keys(folders)
    .sort((a, b) => folders[a].name.localeCompare(folders[b].name))
    .map((id) => ({
      kind: 'folder',
      id,
      count: members.get(id)?.length || 0,
      children: showImages && members.has(id) ? [{ kind: 'gallery', id: `g:${id}`, tagId: id, open: 'folder', items: members.get(id) }] : [],
    }));
  if (loose.length) {
    kids.push({ kind: 'nofolder', id: '__nofolder', count: loose.length, children: showImages ? [{ kind: 'gallery', id: 'g:__nofolder', items: loose }] : [] });
  }
  return kids;
}

// scope: { kind: 'all' } | { kind: 'tag', id } | { kind: 'folder', id } | { kind: 'untagged' }
function buildLayout(data, items, collapsed, showImages, mode, scope, rootLabel) {
  const { tags } = data;
  const prune = scope.kind === 'folder'; // inside a folder, only show tags its images actually use
  const children = childMap(tags);
  const counts = tagCounts(tags, items);
  const direct = new Map();
  const untagged = [];
  for (const it of items) {
    const valid = it.tags.filter((t) => tags[t]);
    if (!valid.length) untagged.push(it);
    for (const t of valid) {
      if (!direct.has(t)) direct.set(t, []);
      direct.get(t).push(it);
    }
  }

  const make = (id, forceOpen = false) => {
    if (prune && !counts[id]) return null;
    const kids = (children.get(id) || []).filter((k) => !prune || counts[k]);
    const isCollapsed = !forceOpen && collapsed.has(id);
    const node = { kind: 'tag', id, childCount: kids.length + (direct.has(id) ? 1 : 0), collapsed: isCollapsed, children: [] };
    if (isCollapsed) return node;
    if (showImages && direct.has(id)) node.children.push({ kind: 'gallery', id: `g:${id}`, tagId: id, open: 'tag', items: direct.get(id) });
    node.children.push(...kids.map((k) => make(k)).filter(Boolean));
    return node;
  };
  const untaggedBranch = (label) => ({
    kind: 'untagged',
    id: UNTAGGED,
    label,
    children: showImages ? [{ kind: 'gallery', id: `g:${UNTAGGED}`, tagId: UNTAGGED, open: 'tag', items: untagged }] : [],
  });

  let rootKids;
  if (scope.kind === 'untagged') {
    rootKids = showImages && items.length ? [{ kind: 'gallery', id: `g:${UNTAGGED}`, tagId: UNTAGGED, open: 'tag', items }] : [];
  } else if (scope.kind === 'tag' && tags[scope.id]) {
    rootKids = make(scope.id, true)?.children ?? [];
  } else if (mode === 'folders') {
    rootKids = folderTree(data, items, showImages);
  } else {
    rootKids = (children.get('') || []).map((id) => make(id)).filter(Boolean);
    if (untagged.length) rootKids.push(untaggedBranch(scope.kind === 'folder' ? 'No tag' : 'Untagged'));
  }

  const root = hierarchy({ kind: 'root', id: 'root', children: rootKids });
  // nodeSize [1, COL] makes separation() return pixels, so mixed node heights pack tightly.
  tree()
    .nodeSize([1, COL])
    .separation((a, b) => (sizeOf(a.data) + sizeOf(b.data)) / 2 + (a.parent === b.parent ? 14 : 30))(root);

  const nodes = root.descendants().map((d) => {
    const n = d.data;
    const base = { id: n.id, type: n.kind, position: { x: d.y, y: d.x - sizeOf(n) / 2 }, draggable: n.kind === 'tag', selectable: false };
    if (n.kind === 'root') return { ...base, data: { label: rootLabel, count: items.length } };
    if (n.kind === 'tag') return { ...base, data: { name: tags[n.id].name, color: tags[n.id].color, count: counts[n.id], childCount: n.childCount, collapsed: n.collapsed } };
    if (n.kind === 'untagged') return { ...base, data: { kind: 'untagged', label: n.label, count: untagged.length } };
    if (n.kind === 'nofolder') return { ...base, data: { kind: 'nofolder', count: n.count } };
    if (n.kind === 'folder') return { ...base, data: { name: data.folders[n.id].name, count: n.count } };
    return { ...base, data: { tagId: n.tagId, open: n.open, items: n.items } };
  });
  const edges = root.links().map((l) => ({
    id: `${l.source.data.id}->${l.target.data.id}`,
    source: l.source.data.id,
    target: l.target.data.id,
    className: l.target.data.kind === 'gallery' ? 'mm-edge-gallery' : 'mm-edge',
  }));
  return { nodes, edges };
}

function MindMap({
  data, visible, active, activeFolders, onCreate, onCreateFolder, onRename, onRenameFolder, onReparent,
  onDropItems, onDropFolder, onFilter, onFilterFolder, onOpen, scope = { kind: 'all' }, fixedMode, rootLabel,
}) {
  const [collapsed, toggleCollapsed, setCollapsed] = useStoredSet('mb.mind.collapsed');
  const [showImages, setShowImages] = useStored('mb.mind.images', true);
  const [storedMode, setMode] = useStored('mb.mind.mode', 'tags');
  const canSwitch = scope.kind === 'all' && !fixedMode;
  const mode = fixedMode || (scope.kind === 'all' ? storedMode : 'tags');
  const [editing, setEditing] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const { fitView, getIntersectingNodes } = useReactFlow();

  const collapsedKey = [...collapsed].sort().join(',');
  const layout = useMemo(
    () => buildLayout(data, visible, collapsed, showImages, mode, scope, rootLabel || data.name),
    [data, visible, collapsedKey, showImages, mode, scope.kind, scope.id, rootLabel], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [nodes, setNodes, onNodesChange] = useNodesState(layout.nodes);
  useEffect(() => setNodes(layout.nodes), [layout, setNodes]);

  // Refit only when the shape of the tree changes, not on rename or recolor.
  const shapeKey = layout.nodes.map((n) => n.id).join('|');
  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: FIT_PADDING, duration: 250 }), 30);
    return () => clearTimeout(t);
  }, [shapeKey, fitView]);

  const findTarget = (node) => {
    const blocked = descendants(data.tags, node.id);
    const hit = getIntersectingNodes(node).find((n) => (n.type === 'tag' || n.type === 'root') && !blocked.has(n.id));
    return hit?.id ?? null;
  };

  // On a tag's page the root node stands for that tag, so "top level" means "inside this tag".
  const rootParent = scope.kind === 'tag' ? scope.id : null;
  const onAddChild = useCallback(async (parentId) => {
    const id = await onCreate('New tag', parentId ?? rootParent);
    if (!id) return;
    if (parentId) toggleCollapsed(parentId, false);
    setEditing(id);
  }, [onCreate, toggleCollapsed, rootParent]);

  const addFolder = async () => {
    const id = await onCreateFolder(`Folder ${Object.keys(data.folders).length + 1}`);
    if (id) setEditing(id);
  };

  const ctx = {
    active, activeFolders, editing, setEditing, dropTarget, onRename, onRenameFolder, onDropItems, onDropFolder,
    onFilter, onFilterFolder, onOpen, onAddChild,
    onToggle: (id) => toggleCollapsed(id),
  };

  const allTagIds = Object.keys(data.tags);

  return (
    <Ctx.Provider value={ctx}>
      <ReactFlow
        nodes={nodes}
        edges={layout.edges}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        colorMode="system"
        fitView
        fitViewOptions={{ padding: FIT_PADDING }}
        minZoom={0.1}
        maxZoom={2.5}
        nodesConnectable={false}
        zoomOnDoubleClick={false}
        onNodeDrag={(_, node) => {
          const t = findTarget(node);
          if (t !== dropTarget) setDropTarget(t);
        }}
        onNodeDragStop={(_, node) => {
          const target = findTarget(node);
          setDropTarget(null);
          const current = data.tags[node.id]?.parentId ?? null;
          const next = target === 'root' ? rootParent : target;
          if (target && next !== current) onReparent(node.id, next);
          setNodes(layout.nodes); // snap back into the auto layout
        }}
      >
        <Background gap={24} size={1} />
        <Controls showInteractive={false} />
        {/* Top-left is kept clear for the floating view dock. */}
        <Panel position="top-right" className="mm-panel">
          {canSwitch && (
            <div className="seg small" role="tablist" aria-label="Map by">
              <button role="tab" aria-selected={mode === 'tags'} className={cls(mode === 'tags' && 'on')} onClick={() => setMode('tags')}>Tags</button>
              <button role="tab" aria-selected={mode === 'folders'} className={cls(mode === 'folders' && 'on')} onClick={() => setMode('folders')}>Folders</button>
            </div>
          )}
          <button className={cls('toggle', showImages && 'on')} aria-pressed={showImages} onClick={() => setShowImages(!showImages)}>
            <ImageIcon size={14} weight={showImages ? 'fill' : 'regular'} aria-hidden /> Images
          </button>
          {mode === 'tags' && (
            <>
              <button className="icon" title="Expand all" aria-label="Expand all" onClick={() => setCollapsed([])}><ArrowsOutLineVertical size={15} /></button>
              <button className="icon" title="Collapse all" aria-label="Collapse all" onClick={() => setCollapsed(allTagIds)}><ArrowsInLineVertical size={15} /></button>
            </>
          )}
          {scope.kind !== 'untagged' && scope.kind !== 'folder' && (
            <button className="primary" onClick={() => (mode === 'tags' ? onAddChild(null) : addFolder())}>
              <Plus size={13} weight="bold" aria-hidden /> {mode === 'tags' ? 'Tag' : 'Folder'}
            </button>
          )}
        </Panel>
        <Panel position="bottom-center" className="mm-hint">
          {mode === 'tags' ? 'Drag a tag onto another to nest it. Drop images on a tag to tag them.' : 'Drop images on a folder to add them. One image can sit in several folders.'}
        </Panel>
      </ReactFlow>
    </Ctx.Provider>
  );
}

export default function MindMapView(props) {
  return (
    <div className="mind-view">
      <ReactFlowProvider>
        <MindMap {...props} />
      </ReactFlowProvider>
    </div>
  );
}
