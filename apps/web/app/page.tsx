import { redirect } from 'next/navigation';

export default function HomePage() {
  // Signed-out visitors are sent to /login by proxy.ts before they get here.
  redirect('/dashboard');
}
