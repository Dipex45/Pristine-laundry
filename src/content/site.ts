import type { DialStep } from '@/components/brand/ProgramDial';

export const HOW_IT_WORKS: DialStep[] = [
  {
    short: 'Book',
    title: 'Book online',
    body: 'Choose what you want us to wash and tell us roughly how much. Choose pickup or bring it to the shop. You will see the price before you book.',
    detail: 'Most bookings are confirmed straight away. If we need to check something, we will get back to you.',
  },
  {
    short: 'Collect',
    title: 'We pick it up, or you bring it',
    body: 'Our rider comes to your house at the time you chose. Or you bring your clothes to our shop in Oja Ife.',
  },
  {
    short: 'Weigh',
    title: 'We weigh and count',
    body: 'We weigh your clothes and count them. If the price changes from what you saw, we will ask you first. You pay nothing extra until you agree.',
    detail: 'For special clothes, we write down each one and its condition when we receive it.',
  },
  {
    short: 'Wash',
    title: 'We wash with care',
    body: 'We sort your clothes by colour and fabric, then wash or dry clean them the right way. You can check the progress on your phone.',
  },
  {
    short: 'Iron',
    title: 'We iron and pack',
    body: 'We iron your clothes, check them well, then fold or hang them and pack them neatly.',
  },
  {
    short: 'Return',
    title: 'You get them back',
    body: 'We bring your clothes to your house, or you pick them up from the shop.',
  },
];

export const WHY_US = [
  { title: 'We keep record of every item', body: 'Every order has a number. We record who picked it up, how much it weighed, and every step after that.', symbol: 'hang' as const },
  { title: 'No hidden charges', body: 'You see the price before you book. If it changes after we weigh your clothes, we ask you first.', symbol: 'wash' as const },
  { title: 'Pickup or drop off', body: 'We can pick up from your house at a time that suits you. Or you can bring your clothes to the shop.', symbol: 'home' as const },
  { title: 'Pay how you like', body: 'Pay online, by bank transfer, or with cash. We confirm every payment ourselves.', symbol: 'iron' as const },
];

export const FAQS: { q: string; a: string; group: 'Booking' | 'Pricing' | 'Payment' | 'Care' }[] = [
  { group: 'Booking', q: 'How do I book?', a: 'Tap "Book a laundry service". Choose what you want washed and how much you have. Then choose pickup or drop off. You will see the price before you book, and you get an order number.' },
  { group: 'Booking', q: 'Do you pick up and deliver?', a: 'Yes. We pick up and deliver around Oja Ife, Ile-Ife. If you live outside our area, book anyway. We will check and let you know. You can also bring your clothes to the shop.' },
  { group: 'Booking', q: 'Can I cancel or change my booking?', a: 'You can cancel from your account before your clothes get to us. After that, please call or message us and we will help.' },
  { group: 'Booking', q: 'Do I need an account?', a: 'Yes. With an account you can follow your order, agree to the final price, and see your receipts. It takes less than a minute to sign up.' },
  { group: 'Pricing', q: 'How much does it cost?', a: 'Washing, and washing with ironing, are priced by weight (per kg). Dry cleaning and ironing are priced per cloth. Bedding and home items are priced per item. Express costs a little extra.' },
  { group: 'Pricing', q: 'What if the final price is different?', a: 'We weigh and count everything when it gets to us. If the price is different from what you saw, we send it to you first. You pay nothing extra until you agree.' },
  { group: 'Pricing', q: 'Can I get my clothes faster?', a: 'Yes. Choose Express when you book and we will do your order first. It costs a little extra.' },
  { group: 'Payment', q: 'How can I pay?', a: 'You can pay online with your card, bank app or USSD (through Paystack). You can also pay by bank transfer, or with cash. We confirm every payment before we mark your order as paid.' },
  { group: 'Payment', q: 'Will I get a receipt?', a: 'Yes. You get a receipt for every payment. You can see it in your account.' },
  { group: 'Care', q: 'What if a cloth is damaged or missing?', a: 'We record what we receive, so we can always check. If anything goes wrong, tell us from your account and we will look into it.' },
  { group: 'Care', q: 'Can you wash native wear, lace and soft fabrics?', a: 'Yes. When you book, tick "special clothes" and tell us what to do. Soft fabrics and dry clean only clothes go for dry cleaning.' },
];

export const NAV = [
  { to: '/services', label: 'Services' },
  { to: '/pricing', label: 'Prices' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/about', label: 'About us' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
];
