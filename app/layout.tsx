import './globals.css';
export const metadata = { title: 'Colocaciones de deuda del Tesoro', description: 'Dashboard en base a datos del MECON' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="es"><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&display=swap" /></head><body>{children}</body></html>;
}
