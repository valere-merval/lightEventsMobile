export type Account = {
  id: number;
  fullName: string;
  email: string;
  phone?: string;
  role?: string;
  verified: boolean;
  apiToken: string;
};

export type TicketType = {
  id: number;
  name: string;
  description?: string;
  kind?: string;
  price: number;
  currency: string;
  quantity: number;
  sold?: number;
};

export type Event = {
  id: number;
  title: string;
  description?: string;
  coverImageUrl?: string;
  category?: string;
  city?: string;
  country?: string;
  venueName?: string;
  roomName?: string;
  addressLine?: string;
  organizerName?: string;
  organizerEmail?: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  status?: string;
  ticketTypes?: TicketType[];
  tickets?: TicketType[];
};

export type Attendee = {
  id: number;
  fullName: string;
  email?: string;
  phone?: string;
  qrCode?: string;
  status?: string;
  countryOfResidence?: string;
};

export type Reservation = {
  id?: number;
  reference?: string;
  eventId?: number;
  status?: string;
  totalAmount?: number;
  currency?: string;
};

export type OrganizerDashboardEvent = {
  event: Event;
  participants: Attendee[];
  reservations: Reservation[];
  participantCountries: Record<string, number>;
  countdownSeconds: number;
};

export type OrganizerDashboard = {
  events: OrganizerDashboardEvent[];
  platformFeePercent: number;
};

export type ScreenKey =
  | 'events'
  | 'dashboard'
  | 'scanner'
  | 'boxOffice'
  | 'waitlist'
  | 'refunds'
  | 'promos'
  | 'seating'
  | 'team'
  | 'marketing'
  | 'settings';
