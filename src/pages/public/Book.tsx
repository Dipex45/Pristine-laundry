import { BookingWizard } from '@/features/bookings/BookingWizard';
import { Container } from '@/components/ui';
import { usePageTitle } from '@/lib/usePageTitle';
import { useBusiness } from '@/app/providers/BusinessProvider';

export default function BookPage() {
  usePageTitle('Book a laundry service');
  const { ready } = useBusiness();
  return (
    <section className="bg-gradient-to-b from-suds to-white">
      <Container className="py-10 sm:py-14">
        <span className="eyebrow"><span className="size-1.5 rounded-full bg-orange-400" />New booking</span>
        <h1 className="mt-2 text-[clamp(2.2rem,5vw,3.4rem)] font-extrabold leading-tight">Book a laundry service</h1>
        <p className="mt-2 max-w-2xl text-lg text-ink-soft">Three quick steps. You will see the price before you book.</p>
        <div className="mt-10">{ready ? <BookingWizard /> : <div className="h-96 animate-pulse rounded-[30px] bg-suds" />}</div>
      </Container>
    </section>
  );
}
