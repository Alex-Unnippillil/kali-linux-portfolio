import dynamic from 'next/dynamic';

const PageSolitaire = dynamic(() => import('../../games/solitaire'), {
  ssr: false,
  loading: () => <p>Loading...</p>,
});

export default function SolitairePage() {
  return <div className="h-[100dvh]"><PageSolitaire /></div>;
}
