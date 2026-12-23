import { redirect } from 'next/navigation';

export default function HomePage() {
  // UI only for now: there is no session yet, so the app opens on the dashboard.
  redirect('/dashboard');
}
