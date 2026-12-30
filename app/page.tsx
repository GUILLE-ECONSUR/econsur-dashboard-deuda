import Dashboard from './Dashboard';
import { seriesBCRA } from '../lib/bcra';

export const revalidate = 3600;
export default async function Page() {
  return <Dashboard series={await seriesBCRA()} hoy={new Date().toISOString().slice(0, 10)} />;
}
