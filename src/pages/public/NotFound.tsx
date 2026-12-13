import { Link } from 'react-router-dom';
import { Porthole } from '@/components/brand/Porthole';
import { usePageTitle } from '@/lib/usePageTitle';

export default function NotFound() {
  usePageTitle('Page not found');
  return (
    <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-20 sm:px-6 md:grid-cols-2">
      <Porthole className="mx-auto w-full max-w-[300px]" spin="fast" />
      <div>
        <span className="eyebrow">Error 404</span>
        <h1 className="mt-3 text-5xl font-extrabold">Page not found.</h1>
        <p className="mt-4 text-lg text-ink-soft">We could not find this page. Let us take you back.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/" className="btn btn-primary">Back home</Link>
          <Link to="/book" className="btn btn-ghost">Book a service</Link>
        </div>
      </div>
    </section>
  );
}
