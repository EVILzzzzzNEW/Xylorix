import { FirebaseProvider } from '@/components/FirebaseProvider';
import { XylorixApp } from '@/components/XylorixApp';

export default function HomePage() {
  return (
    <FirebaseProvider>
      <XylorixApp />
    </FirebaseProvider>
  );
}
