import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import {
  API_BASE,
  checkIn,
  createBoxOfficeReservation,
  fetchEvents,
  fetchOrganizerDashboard,
  requestLoginCode,
  verifyLoginCode,
} from './src/api';
import { clearSession, loadSession, saveSession } from './src/storage';
import type { Account, Attendee, Event, OrganizerDashboard, ScreenKey, TicketType } from './src/types';

const tabs: Array<{ key: ScreenKey; label: string }> = [
  { key: 'events', label: 'Events' },
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'scanner', label: 'Scanner' },
  { key: 'boxOffice', label: 'Box office' },
  { key: 'waitlist', label: 'Waitlist' },
  { key: 'refunds', label: 'Refunds' },
  { key: 'promos', label: 'Promos' },
  { key: 'seating', label: 'Seating' },
  { key: 'team', label: 'Team' },
  { key: 'marketing', label: 'Marketing' },
  { key: 'settings', label: 'Settings' },
];

export default function App() {
  const [account, setAccount] = useState<Account | null>(null);
  const [booting, setBooting] = useState(true);
  const [active, setActive] = useState<ScreenKey>('events');
  const [events, setEvents] = useState<Event[]>([]);
  const [dashboard, setDashboard] = useState<OrganizerDashboard | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    loadSession().then(setAccount).finally(() => setBooting(false));
  }, []);

  async function refresh(currentAccount = account) {
    if (!currentAccount) return;
    setLoading(true);
    setNotice(null);
    try {
      const [allEvents, orgDashboard] = await Promise.all([
        fetchEvents(),
        fetchOrganizerDashboard(currentAccount.email),
      ]);
      setEvents(allEvents);
      setDashboard(orgDashboard);
      setSelectedEventId((previous) => previous ?? orgDashboard.events[0]?.event.id ?? allEvents[0]?.id ?? null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to refresh organizer data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (account) void refresh(account);
  }, [account?.email]);

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedEventId) ?? dashboard?.events[0]?.event ?? events[0],
    [dashboard?.events, events, selectedEventId],
  );

  if (booting) {
    return <Centered message="Loading LightEvents Organizer…" />;
  }

  if (!account) {
    return <LoginScreen onLogin={(next) => { setAccount(next); void saveSession(next); }} />;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>LightEvents Organizer</Text>
          <Text style={styles.subtle}>{account.fullName || account.email}</Text>
        </View>
        <Pressable
          style={styles.ghostButton}
          onPress={async () => {
            await clearSession();
            setAccount(null);
          }}
        >
          <Text style={styles.ghostButtonText}>Logout</Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {tabs.map((tab) => (
          <Pressable key={tab.key} onPress={() => setActive(tab.key)} style={[styles.tab, active === tab.key && styles.tabActive]}>
            <Text style={[styles.tabText, active === tab.key && styles.tabTextActive]}>{tab.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {loading ? <ActivityIndicator style={styles.loader} /> : null}

      <ScrollView contentContainerStyle={styles.content}>
        {active === 'events' && <EventsScreen events={events} selectedEventId={selectedEventId} onSelect={setSelectedEventId} onRefresh={() => refresh()} />}
        {active === 'dashboard' && <DashboardScreen dashboard={dashboard} />}
        {active === 'scanner' && <ScannerScreen selectedEvent={selectedEvent} />}
        {active === 'boxOffice' && <BoxOfficeScreen events={events} selectedEventId={selectedEventId} onSelectEvent={setSelectedEventId} />}
        {active === 'waitlist' && <SimpleOpsScreen title="Waitlist" bullets={["Add walk-up guests when a ticket tier is sold out.", "Mark priority, notes and preferred contact channel.", "Backend ready: /api/waitlist and /api/events/{id}/waitlist."]} />}
        {active === 'refunds' && <SimpleOpsScreen title="Refunds" bullets={["Search a reservation reference or buyer email.", "Capture refund reason and internal note.", "Backend ready: /api/refunds for requests and status updates."]} />}
        {active === 'promos' && <SimpleOpsScreen title="Promos" bullets={["Create promo codes, quota and expiry.", "Preview discount impact before publishing.", "Backend ready: /api/promo-codes and /api/promo-codes/redeem."]} />}
        {active === 'seating' && <SimpleOpsScreen title="Seating" bullets={["Track zones, rows and reserved seats.", "Use notes for accessibility or VIP placement.", "Backend ready: /api/seat-maps, /api/seat-maps/seats and seat reserve/release."]} />}
        {active === 'team' && <SimpleOpsScreen title="Team" bullets={["Invite check-in staff, cashiers and marketers.", "Assign roles per event.", "Backend ready: /api/team-members and /api/events/{id}/team."]} />}
        {active === 'marketing' && <SimpleOpsScreen title="Marketing" bullets={["Quick checklist for WhatsApp, email, QR flyers and social posts.", "Track campaign notes for each event.", "Backend ready: /api/marketing-campaigns and /api/tracking-links."]} />}
        {active === 'settings' && <SettingsScreen account={account} apiBase={API_BASE} eventCount={events.length} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function LoginScreen({ onLogin }: { onLogin: (account: Account) => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      if (step === 'email') {
        const result = await requestLoginCode(email);
        setMessage(result.message || 'Code sent. Check email/dev logs.');
        setStep('code');
      } else {
        const account = await verifyLoginCode(email, code);
        await saveSession(account);
        onLogin(account);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.loginWrap}>
      <StatusBar style="dark" />
      <View style={styles.loginCard}>
        <Text style={styles.logo}>⚡</Text>
        <Text style={styles.loginTitle}>LightEvents Organizer</Text>
        <Text style={styles.loginSubtitle}>Login with your organizer email, then enter the one-time code.</Text>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="organizer@example.com" />
        {step === 'code' ? <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="123456" /> : null}
        {message ? <Text style={styles.notice}>{message}</Text> : null}
        <Pressable disabled={busy || !email.trim()} style={[styles.primaryButton, busy && styles.disabled]} onPress={submit}>
          <Text style={styles.primaryButtonText}>{busy ? 'Please wait…' : step === 'email' ? 'Send login code' : 'Verify and enter'}</Text>
        </Pressable>
        <Text style={styles.subtle}>API: {API_BASE}</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

function EventsScreen({ events, selectedEventId, onSelect, onRefresh }: { events: Event[]; selectedEventId: number | null; onSelect: (id: number) => void; onRefresh: () => void }) {
  return (
    <View>
      <SectionHeader title="Organizer events" action="Refresh" onAction={onRefresh} />
      {events.length === 0 ? <Empty text="No events loaded yet." /> : null}
      {events.map((event) => (
        <Pressable key={event.id} style={[styles.card, selectedEventId === event.id && styles.cardSelected]} onPress={() => onSelect(event.id)}>
          <Text style={styles.cardTitle}>{event.title}</Text>
          <Text style={styles.subtle}>{formatDate(event.startsAt)} · {event.city || 'Online'} {event.country ? `, ${event.country}` : ''}</Text>
          <Text style={styles.subtle}>Capacity {event.capacity} · {(event.tickets ?? event.ticketTypes ?? []).length} ticket types</Text>
        </Pressable>
      ))}
    </View>
  );
}

function DashboardScreen({ dashboard }: { dashboard: OrganizerDashboard | null }) {
  const totals = useMemo(() => {
    const items = dashboard?.events ?? [];
    return items.reduce(
      (acc, item) => ({
        sold: acc.sold + item.participants.length,
        checkedIn: acc.checkedIn + item.participants.filter((p) => p.status === 'CHECKED_IN').length,
        reservations: acc.reservations + item.reservations.length,
      }),
      { sold: 0, checkedIn: 0, reservations: 0 },
    );
  }, [dashboard]);

  return (
    <View>
      <SectionHeader title="Sales and check-ins" />
      <View style={styles.metricRow}>
        <Metric label="Sold" value={totals.sold} />
        <Metric label="Checked in" value={totals.checkedIn} />
        <Metric label="Reservations" value={totals.reservations} />
      </View>
      <Text style={styles.subtle}>Platform fee: {dashboard?.platformFeePercent ?? 0}%</Text>
      {(dashboard?.events ?? []).map((item) => (
        <View key={item.event.id} style={styles.card}>
          <Text style={styles.cardTitle}>{item.event.title}</Text>
          <Text style={styles.subtle}>{item.participants.length} participants · {item.reservations.length} reservations</Text>
          {Object.entries(item.participantCountries).slice(0, 4).map(([country, count]) => (
            <Text key={country} style={styles.subtle}>{country}: {count}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function ScannerScreen({ selectedEvent }: { selectedEvent?: Event }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState('');
  const [scanned, setScanned] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function submit(code: string) {
    if (!code.trim()) return;
    setScanned(true);
    setResult('Checking ticket…');
    try {
      const attendee = await checkIn(code);
      setResult(`Checked in: ${attendee.fullName}${attendee.email ? ` (${attendee.email})` : ''}`);
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'Check-in failed.');
    }
  }

  function onBarcodeScanned(scan: BarcodeScanningResult) {
    if (!scanned) void submit(scan.data);
  }

  const canUseCamera = permission?.granted;

  return (
    <View>
      <SectionHeader title="QR check-in" />
      <Text style={styles.subtle}>Selected event: {selectedEvent?.title ?? 'none'}</Text>
      {!permission?.granted ? (
        <Pressable style={styles.secondaryButton} onPress={requestPermission}>
          <Text style={styles.secondaryButtonText}>Enable camera scanner</Text>
        </Pressable>
      ) : null}
      {canUseCamera && !scanned ? (
        <CameraView style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onBarcodeScanned} />
      ) : null}
      <Field label="Manual QR / ticket code fallback" value={manualCode} onChangeText={setManualCode} placeholder="Paste QR code" autoCapitalize="none" />
      <Pressable style={styles.primaryButton} onPress={() => submit(manualCode)}>
        <Text style={styles.primaryButtonText}>Check in manually</Text>
      </Pressable>
      {scanned ? (
        <Pressable style={styles.ghostButton} onPress={() => { setScanned(false); setManualCode(''); }}>
          <Text style={styles.ghostButtonText}>Scan another</Text>
        </Pressable>
      ) : null}
      {result ? <Text style={styles.notice}>{result}</Text> : null}
    </View>
  );
}

function BoxOfficeScreen({ events, selectedEventId, onSelectEvent }: { events: Event[]; selectedEventId: number | null; onSelectEvent: (id: number) => void }) {
  const event = events.find((item) => item.id === selectedEventId) ?? events[0];
  const tickets = event?.tickets ?? event?.ticketTypes ?? [];
  const firstTicket = tickets[0];
  const [ticketTypeId, setTicketTypeId] = useState<string>('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    setTicketTypeId(String(firstTicket?.id ?? ''));
  }, [firstTicket?.id]);

  async function sell() {
    if (!event) return;
    try {
      const reservation = await createBoxOfficeReservation({
        eventId: event.id,
        ticketTypeId: Number(ticketTypeId),
        buyerName,
        buyerEmail,
        buyerPhone,
        quantity: Number(quantity || '1'),
      });
      setResult(`Reservation created: ${reservation.reference ?? reservation.id ?? 'pending reference'}`);
      setBuyerName('');
      setBuyerEmail('');
      setBuyerPhone('');
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'Unable to create box office sale.');
    }
  }

  return (
    <View>
      <SectionHeader title="Box office sale" />
      <EventPicker events={events} selectedEventId={event?.id ?? null} onSelect={onSelectEvent} />
      <TicketPicker tickets={tickets} selectedId={ticketTypeId} onSelect={setTicketTypeId} />
      <Field label="Buyer name" value={buyerName} onChangeText={setBuyerName} placeholder="Full name" />
      <Field label="Buyer email" value={buyerEmail} onChangeText={setBuyerEmail} placeholder="buyer@example.com" keyboardType="email-address" autoCapitalize="none" />
      <Field label="Phone / WhatsApp" value={buyerPhone} onChangeText={setBuyerPhone} placeholder="+225…" keyboardType="phone-pad" />
      <Field label="Quantity" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" />
      <Pressable disabled={!event || !ticketTypeId || !buyerName || !buyerEmail} style={styles.primaryButton} onPress={sell}>
        <Text style={styles.primaryButtonText}>Create paid reservation</Text>
      </Pressable>
      {result ? <Text style={styles.notice}>{result}</Text> : null}
    </View>
  );
}

function SettingsScreen({ account, apiBase, eventCount }: { account: Account; apiBase: string; eventCount: number }) {
  return (
    <View>
      <SectionHeader title="Webhooks and settings" />
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Session</Text>
        <Text style={styles.subtle}>Email: {account.email}</Text>
        <Text style={styles.subtle}>Role: {account.role ?? 'ORGANIZER'}</Text>
        <Text style={styles.subtle}>Token stored locally with AsyncStorage.</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>API</Text>
        <Text style={styles.subtle}>{apiBase}</Text>
        <Text style={styles.subtle}>{eventCount} events loaded.</Text>
      </View>
      <SimpleOpsScreen title="Webhook placeholders" bullets={["Ticket sold", "Payment confirmed", "Refund requested", "Check-in completed"]} />
    </View>
  );
}

function SimpleOpsScreen({ title, bullets }: { title: string; bullets: string[] }) {
  const [note, setNote] = useState('');
  return (
    <View>
      <SectionHeader title={title} />
      <View style={styles.card}>
        {bullets.map((bullet) => <Text key={bullet} style={styles.bullet}>• {bullet}</Text>)}
      </View>
      <Field label="Quick note" value={note} onChangeText={setNote} placeholder="Add an operational note for the team" multiline />
      <Pressable style={styles.secondaryButton} onPress={() => Alert.alert(title, note || 'No note entered yet.')}>
        <Text style={styles.secondaryButtonText}>Save local draft</Text>
      </Pressable>
    </View>
  );
}

function EventPicker({ events, selectedEventId, onSelect }: { events: Event[]; selectedEventId: number | null; onSelect: (id: number) => void }) {
  return (
    <FlatList
      horizontal
      data={events}
      keyExtractor={(event) => String(event.id)}
      showsHorizontalScrollIndicator={false}
      renderItem={({ item }) => (
        <Pressable style={[styles.pill, selectedEventId === item.id && styles.pillActive]} onPress={() => onSelect(item.id)}>
          <Text style={[styles.pillText, selectedEventId === item.id && styles.pillTextActive]}>{item.title}</Text>
        </Pressable>
      )}
    />
  );
}

function TicketPicker({ tickets, selectedId, onSelect }: { tickets: TicketType[]; selectedId: string; onSelect: (id: string) => void }) {
  if (tickets.length === 0) return <Empty text="No ticket types available for this event." />;
  return (
    <FlatList
      horizontal
      data={tickets}
      keyExtractor={(ticket) => String(ticket.id)}
      showsHorizontalScrollIndicator={false}
      renderItem={({ item }) => (
        <Pressable style={[styles.pill, selectedId === String(item.id) && styles.pillActive]} onPress={() => onSelect(String(item.id))}>
          <Text style={[styles.pillText, selectedId === String(item.id) && styles.pillTextActive]}>{item.name} · {item.price} {item.currency}</Text>
        </Pressable>
      )}
    />
  );
}

function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const { label, style, ...inputProps } = props;
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...inputProps} style={[styles.input, style]} placeholderTextColor="#94a3b8" />
    </View>
  );
}

function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? <Pressable onPress={onAction}><Text style={styles.link}>{action}</Text></Pressable> : null}
    </View>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.subtle}>{label}</Text>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

function Centered({ message }: { message: string }) {
  return (
    <SafeAreaView style={styles.centered}>
      <ActivityIndicator />
      <Text style={styles.subtle}>{message}</Text>
    </SafeAreaView>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#f8fafc' },
  header: { padding: 18, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 22, fontWeight: '800', color: '#111827' },
  subtle: { color: '#64748b', marginTop: 4 },
  tabs: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  tab: { paddingHorizontal: 14, paddingVertical: 9, backgroundColor: '#e2e8f0', borderRadius: 999 },
  tabActive: { backgroundColor: '#2563eb' },
  tabText: { color: '#334155', fontWeight: '700' },
  tabTextActive: { color: 'white' },
  content: { padding: 16, paddingBottom: 40 },
  loader: { marginVertical: 8 },
  notice: { backgroundColor: '#eff6ff', color: '#1d4ed8', padding: 12, marginHorizontal: 16, marginVertical: 8, borderRadius: 12, overflow: 'hidden' },
  loginWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc', padding: 20 },
  loginCard: { width: '100%', maxWidth: 460, backgroundColor: 'white', padding: 22, borderRadius: 24, shadowColor: '#0f172a', shadowOpacity: 0.1, shadowRadius: 18, elevation: 4 },
  logo: { fontSize: 42, textAlign: 'center' },
  loginTitle: { fontSize: 26, fontWeight: '900', textAlign: 'center', color: '#111827' },
  loginSubtitle: { color: '#64748b', textAlign: 'center', marginVertical: 12, lineHeight: 20 },
  fieldWrap: { marginTop: 12 },
  label: { color: '#334155', fontWeight: '700', marginBottom: 6 },
  input: { backgroundColor: 'white', borderColor: '#cbd5e1', borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: '#0f172a', minHeight: 46 },
  primaryButton: { backgroundColor: '#2563eb', padding: 14, borderRadius: 14, alignItems: 'center', marginTop: 14 },
  primaryButtonText: { color: 'white', fontWeight: '800' },
  secondaryButton: { backgroundColor: '#dbeafe', padding: 13, borderRadius: 14, alignItems: 'center', marginTop: 14 },
  secondaryButtonText: { color: '#1d4ed8', fontWeight: '800' },
  ghostButton: { padding: 10, borderRadius: 12 },
  ghostButtonText: { color: '#2563eb', fontWeight: '800' },
  disabled: { opacity: 0.55 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 22, fontWeight: '900', color: '#111827' },
  link: { color: '#2563eb', fontWeight: '800' },
  card: { backgroundColor: 'white', borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  cardSelected: { borderColor: '#2563eb', borderWidth: 2 },
  cardTitle: { color: '#111827', fontSize: 17, fontWeight: '800' },
  metricRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  metric: { flex: 1, backgroundColor: 'white', padding: 14, borderRadius: 16, borderColor: '#e2e8f0', borderWidth: 1 },
  metricValue: { fontSize: 26, fontWeight: '900', color: '#2563eb' },
  bullet: { color: '#334155', lineHeight: 22, marginBottom: 6 },
  empty: { color: '#64748b', backgroundColor: '#f1f5f9', padding: 14, borderRadius: 14, marginBottom: 12 },
  camera: { height: 280, borderRadius: 18, overflow: 'hidden', marginVertical: 14 },
  pill: { maxWidth: 240, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#e2e8f0', borderRadius: 999, marginRight: 8, marginBottom: 12 },
  pillActive: { backgroundColor: '#1d4ed8' },
  pillText: { color: '#334155', fontWeight: '700' },
  pillTextActive: { color: 'white' },
});
