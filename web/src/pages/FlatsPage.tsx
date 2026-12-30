import { FlatsExplorer } from '../components/FlatsExplorer';

export function FlatsPage({ initialViewMode = 'list' }: { initialViewMode?: 'list' | 'map' }) {
  return <FlatsExplorer initialViewMode={initialViewMode} />;
}
