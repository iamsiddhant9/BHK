export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  area: string;
  quote: string;
}

export const FEATURED_TESTIMONIALS: TestimonialItem[] = [
  {
    id: 'shreya-kharghar',
    name: 'Shreya',
    role: 'Bhartiya Vidyapeeth Student',
    area: 'Kharghar',
    quote: 'As a student in Kharghar, this is the best platform to find flats.',
  },
  {
    id: 'saniya-kharghar',
    name: 'Saniya',
    role: 'Working Professional',
    area: 'Kharghar',
    quote: 'One thing I liked about findmeflats is the number of options available for girls.',
  },
  {
    id: 'anjali-kharghar',
    name: 'Anjali',
    role: 'Bhartiya Vidyapeeth Student',
    area: 'Kharghar',
    quote:
      "Here I didn't have to search for new flatmates, I got the preoccupied flats unlike nobrokerage and other apps.",
  },
];
