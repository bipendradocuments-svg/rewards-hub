import { PROGRAMME_CATALOG } from '../data/catalog';
import { DocumentImportCategory, ExtractedImportDraft } from '../types/domain';
import { addMonthsIso, todayIso } from './format';

const MONTH_INDEX: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

function extractIsoDates(text: string): string[] {
  const found: string[] = [];

  // YYYY-MM-DD
  const isoRegex = /\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g;
  let m: RegExpExecArray | null;
  while ((m = isoRegex.exec(text)) !== null) {
    found.push(`${m[1]}-${m[2]}-${m[3]}`);
  }

  // DD Mon YYYY or DD Month YYYY
  const humanRegex =
    /\b([0-2]?\d|3[01])\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[,\s]+(20\d{2})\b/gi;
  while ((m = humanRegex.exec(text)) !== null) {
    const day = m[1].padStart(2, '0');
    const month = MONTH_INDEX[m[2].toLowerCase()];
    const year = m[3];
    if (month) {
      found.push(`${year}-${month}-${day}`);
    }
  }

  // DD/MM/YYYY
  const slashRegex = /\b([0-2]?\d|3[01])\/(0?\d|1[0-2])\/(20\d{2})\b/g;
  while ((m = slashRegex.exec(text)) !== null) {
    const day = m[1].padStart(2, '0');
    const month = m[2].padStart(2, '0');
    found.push(`${m[3]}-${month}-${day}`);
  }

  return Array.from(new Set(found));
}

export function extractStructuredDraftFromText(
  rawText: string,
  fileName: string,
  category: DocumentImportCategory
): ExtractedImportDraft {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lower = normalized.toLowerCase();

  // Detect programme from catalogue or common brand names
  let matchedProgramme = PROGRAMME_CATALOG.find((item) => {
    const tokens = item.name.toLowerCase().split(/\s+/);
    return (
      lower.includes(item.name.toLowerCase()) ||
      (tokens[0].length >= 4 && lower.includes(tokens[0]))
    );
  });

  if (!matchedProgramme) {
    if (lower.includes('skywards') || lower.includes('emirates') || /\bek\s?\d{3}\b/i.test(normalized)) {
      matchedProgramme = PROGRAMME_CATALOG.find((p) => p.id === 'emirates-skywards');
    } else if (lower.includes('krisflyer') || /\bsq\s?\d{3}\b/i.test(normalized)) {
      matchedProgramme = PROGRAMME_CATALOG.find((p) => p.id === 'singapore-krisflyer');
    } else if (lower.includes('maharaja') || lower.includes('air india') || /\bai\s?\d{3}\b/i.test(normalized)) {
      matchedProgramme = PROGRAMME_CATALOG.find((p) => p.id === 'air-india-maharaja');
    } else if (lower.includes('bonvoy') || lower.includes('marriott') || lower.includes('westin') || lower.includes('sheraton')) {
      matchedProgramme = PROGRAMME_CATALOG.find((p) => p.id === 'marriott-bonvoy');
    } else if (lower.includes('hyatt')) {
      matchedProgramme = PROGRAMME_CATALOG.find((p) => p.id === 'world-of-hyatt');
    } else if (lower.includes('infinia') || lower.includes('smartbuy') || lower.includes('hdfc')) {
      matchedProgramme = PROGRAMME_CATALOG.find((p) => p.id === 'hdfc-bank-rewards');
    }
  }

  const programmeName = matchedProgramme?.name || 'Custom / Unmatched Programme';

  // Flight number pattern (e.g., EK 501, SQ403, AI 101, QR 571, BA 138)
  const flightMatch = normalized.match(/\b(EK|SQ|AI|QR|BA|6E|UK|LH|AF|EY)\s?-?\s?(\d{2,4})\b/);
  const flightNumber = flightMatch ? `${flightMatch[1]} ${flightMatch[2]}` : undefined;

  // Airport route (e.g. BOM -> DXB, DEL to SIN, BLR - LHR)
  const routeMatch =
    normalized.match(/\b([A-Z]{3})\s*(?:->|→|to|–|-)\s*([A-Z]{3})\b/) ||
    normalized.match(/From[:\s]+([A-Z]{3})\b[\s\S]{0,40}?\bTo[:\s]+([A-Z]{3})\b/i);
  const departureAirport = routeMatch ? routeMatch[1].toUpperCase() : undefined;
  const arrivalAirport = routeMatch ? routeMatch[2].toUpperCase() : undefined;

  // Booking reference / PNR
  const pnrMatch = normalized.match(
    /(?:PNR|Booking\s*(?:Ref|Reference|Code)|Confirmation(?:\s*#|\s*Code)?)[:\s#]*([A-Z0-9]{5,8})\b/i
  );
  const bookingReference = pnrMatch ? pnrMatch[1].toUpperCase() : undefined;

  // Membership number
  const memberMatch = normalized.match(
    /(?:Membership|Member|Account|Skywards|KrisFlyer|Bonvoy)\s*(?:No|Number|ID|#)[:\s]*([A-Z0-9-]{6,16})\b/i
  );
  const membershipNumber = memberMatch ? memberMatch[1].toUpperCase() : undefined;

  // Points earned / redeemed
  let pointsDelta: number | undefined;
  const pointsMatch = normalized.match(
    /([+-]?\s?\d{1,3}(?:,\d{3})+|[+-]?\s?\d{3,7})\s*(?:Skywards\s*Miles|KrisFlyer\s*Miles|Maharaja\s*Points|Bonvoy\s*Points|Avios|Miles|Reward\s*Points|Points)\b/i
  );
  if (pointsMatch) {
    const rawNum = Number(pointsMatch[1].replace(/[,\s+]/g, ''));
    if (!Number.isNaN(rawNum)) {
      const isRedemption = /\b(redeem|redeemed|deducted|spent|used)\b/i.test(normalized);
      pointsDelta = isRedemption && rawNum > 0 ? -rawNum : rawNum;
    }
  }

  // Monetary / voucher value (₹ or INR)
  let voucherValueInr: number | undefined;
  const valueMatch = normalized.match(/(?:₹|INR|Rs\.?)\s*(\d{1,3}(?:,\d{3})*|\d{3,6})/i);
  if (valueMatch) {
    const parsed = Number(valueMatch[1].replace(/,/g, ''));
    if (!Number.isNaN(parsed)) voucherValueInr = parsed;
  }

  const dates = extractIsoDates(normalized);
  const travelOrCheckInDate = dates[0] || todayIso();
  const checkOutDate = dates.length >= 2 ? dates[1] : undefined;

  // Expiry date explicit mention
  let expiryDate: string | undefined;
  const expiryLineMatch = normalized.match(/(?:expir(?:es|y|ation)|valid\s*(?:until|thru|till))[^\n]{0,45}/i);
  if (expiryLineMatch) {
    const expDates = extractIsoDates(expiryLineMatch[0]);
    if (expDates[0]) expiryDate = expDates[0];
  }
  if (!expiryDate && dates.length > 0) {
    expiryDate = dates[dates.length - 1];
  }

  // Classify detected document kind
  let detectedKind: ExtractedImportDraft['detectedKind'] = 'points_statement';
  if (category === 'membership_card') {
    detectedKind = 'membership_card';
  } else if (category === 'reward_certificate' || /\b(voucher|certificate|free\s*night|e-voucher|lounge\s*pass)\b/i.test(normalized)) {
    detectedKind = 'voucher';
  } else if (flightNumber || (departureAirport && arrivalAirport)) {
    detectedKind = 'flight_booking';
  } else if (/\b(check-in|check\s*in|hotel|resort|nights?\s*stay)\b/i.test(normalized)) {
    detectedKind = 'hotel_booking';
  }

  const passengerMatch = normalized.match(/(?:Passenger|Guest|Traveller|Member[ \t]*Name)[: \t]+([A-Za-z][A-Za-z \t.]{2,35})/i);
  const passengerName = passengerMatch ? passengerMatch[1].trim() : undefined;

  return {
    detectedKind,
    confidenceNote:
      rawText.trim().length > 20
        ? 'Extracted locally from document text. Please verify every field before confirming.'
        : `File "${fileName}" staged for review. Complete or adjust fields below before saving.`,
    programmeName,
    membershipNumber,
    bookingReference,
    airlineOrHotelName: matchedProgramme?.name,
    flightNumber,
    departureAirport,
    arrivalAirport,
    travelOrCheckInDate,
    checkOutDate,
    passengerName,
    pointsDelta,
    voucherName:
      detectedKind === 'voucher' ? `${programmeName} Reward Certificate / Voucher` : undefined,
    voucherValueInr,
    expiryDate: expiryDate || addMonthsIso(todayIso(), 12),
    summaryNotes: `Imported from ${fileName}`,
  };
}

export const SAMPLE_EMAIL_TEMPLATES: { label: string; category: DocumentImportCategory; fileName: string; content: string }[] = [
  {
    label: 'Flight Booking Email (.eml)',
    category: 'email_eml',
    fileName: 'emirates_ek501_booking.eml',
    content: `Subject: Your Emirates Booking Confirmation - PNR K8M4QZ
From: do-not-reply@emirates.com
Passenger: Aarav Sharma
Membership Number: EK948201553
Flight: EK 501
Route: BOM -> DXB
Travel Date: 18 Jan 2027
Estimated Earnings: 2,450 Skywards Miles
Notes: Economy Flex Plus fare.`,
  },
  {
    label: 'Hotel Folio / Confirmation',
    category: 'booking_confirmation',
    fileName: 'marriott_goa_stay.eml',
    content: `Subject: Reservation Confirmation #94827163 - JW Marriott Goa
Guest: Aarav Sharma
Marriott Bonvoy Number: MB440192837
Check-in: 12 Feb 2027
Check-out: 15 Feb 2027
Estimated Earnings: 14,800 Bonvoy Points`,
  },
  {
    label: 'Free-Night / Reward Voucher Email',
    category: 'reward_certificate',
    fileName: 'hyatt_cat1_4_certificate.eml',
    content: `Subject: You earned a World of Hyatt Free Night Award!
Member Name: Aarav Sharma
Confirmation Code: HYFN-2027-8841
Certificate Value: INR 18,000
Valid Until: 15 May 2027
Details: Category 1-4 Complimentary Free Night Award.`,
  },
];
