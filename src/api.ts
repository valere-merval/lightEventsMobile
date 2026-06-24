import type { Account, Attendee, Event, OrganizerDashboard, Reservation } from './types';

export const DEFAULT_API_BASE = 'http://localhost:8080/api';
export const API_BASE = process.env.EXPO_PUBLIC_LIGHTEVENTS_API_BASE ?? DEFAULT_API_BASE;

export class ApiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { 'X-LightEvents-Token': token } : {}),
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new ApiError(text || `Request failed with ${response.status}`, response.status);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function requestLoginCode(email: string): Promise<{ email: string; message: string }> {
  return request('/auth/login/request-code', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim() }),
  });
}

export function verifyLoginCode(email: string, code: string): Promise<Account> {
  return request('/auth/login/verify', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), code: code.trim() }),
  });
}

export function fetchEvents(): Promise<Event[]> {
  return request('/events?publishedOnly=false&upcomingOnly=false');
}

export function fetchOrganizerDashboard(email?: string): Promise<OrganizerDashboard> {
  const query = email ? `?email=${encodeURIComponent(email)}` : '';
  return request(`/dashboard/organizer${query}`);
}

export function fetchAttendees(eventId: number): Promise<Attendee[]> {
  return request(`/events/${eventId}/attendees`);
}

export function checkIn(qrCode: string): Promise<Attendee> {
  return request('/events/check-in', {
    method: 'POST',
    body: JSON.stringify({ qrCode: qrCode.trim() }),
  });
}

export function createBoxOfficeReservation(payload: {
  eventId: number;
  ticketTypeId: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  quantity: number;
}): Promise<Reservation> {
  return request(`/events/${payload.eventId}/reservations`, {
    method: 'POST',
    body: JSON.stringify({
      buyerName: payload.buyerName,
      buyerEmail: payload.buyerEmail,
      buyerPhone: payload.buyerPhone,
      buyerWhatsapp: payload.buyerPhone,
      companyPurchase: false,
      deliveryPreference: 'box-office',
      ticketTypeId: payload.ticketTypeId,
      quantity: payload.quantity,
      holders: [{ fullName: payload.buyerName, email: payload.buyerEmail, phone: payload.buyerPhone }],
      payNow: true,
    }),
  });
}
