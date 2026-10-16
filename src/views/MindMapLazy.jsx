import { lazy, Suspense } from 'react';

// The mind map pulls in React Flow and d3, so it loads only when a mind map is first opened.
const MindMapView = lazy(() => import('./MindMapView.jsx'));

export default function MindMapLazy(props) {
  return (
    <Suspense fallback={<div className="mind-view mind-loading" aria-busy="true" aria-label="Loading mind map" />}>
      <MindMapView {...props} />
    </Suspense>
  );
}
