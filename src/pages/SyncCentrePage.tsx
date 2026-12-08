import React, { useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Lock,
  Mail,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { PROGRAMME_CATALOG } from '../data/catalog';
import { useRewards } from '../context/RewardsContext';
import {
  addPointsTransactionWithBatches,
  recordAudit,
  saveMembership,
  saveTravelRecord,
  saveVoucherOrBenefit,
} from '../db/repository';
import {
  DocumentImportCategory,
  ExtractedImportDraft,
} from '../types/domain';
import {
  extractStructuredDraftFromText,
  SAMPLE_EMAIL_TEMPLATES,
} from '../utils/documentParser';
import {
  createId,
  daysBetween,
  formatDateTimeHuman,
  todayIso,
} from '../utils/format';

export function SyncCentrePage() {
  const {
    db,
    memberships,
    familyMembers,
    importedDocuments,
    showToast,
  } = useRewards();

  const [docCategory, setDocCategory] = useState<DocumentImportCategory>('email_eml');
  const [rawInputText, setRawInputText] = useState('');
  const [stagedFileName, setStagedFileName] = useState('pasted_confirmation.eml');

  // Mandatory Review & Confirmation State
  const [reviewDraft, setReviewDraft] = useState<ExtractedImportDraft | null>(null);
  const [targetMembershipId, setTargetMembershipId] = useState<string>('');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStagedFileName(file.name);

    let extractedText = '';
    if (
      file.type.startsWith('text/') ||
      file.name.endsWith('.eml') ||
      file.name.endsWith('.txt') ||
      file.name.endsWith('.csv')
    ) {
      extractedText = await file.text();
    } else if (file.type === 'application/pdf') {
      // Extract readable ASCII runs from text-based PDFs locally without uploading to third-party servers
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let ascii = '';
      for (let i = 0; i < Math.min(bytes.length, 250000); i++) {
        const c = bytes[i];
        if ((c >= 32 && c <= 126) || c === 10 || c === 13) {
          ascii += String.fromCharCode(c);
        } else {
          ascii += ' ';
        }
      }
      extractedText = ascii.replace(/\s{3,}/g, '\n');
    } else {
      extractedText = `Uploaded image/card file: ${file.name}`;
    }

    setRawInputText(extractedText.slice(0, 10000));
    const draft = extractStructuredDraftFromText(extractedText, file.name, docCategory);
    stageDraftForReview(draft);
  };

  const stageDraftForReview = (draft: ExtractedImportDraft) => {
    setReviewDraft(draft);
    const matchedExisting = memberships.find(
      (m) => m.programmeName.toLowerCase() === draft.programmeName.toLowerCase()
    );
    setTargetMembershipId(matchedExisting?.id || '');
  };

  const handleParseText = () => {
    if (!rawInputText.trim()) {
      showToast('Paste an email/statement or upload a file first.', 'warning');
      return;
    }
    const draft = extractStructuredDraftFromText(rawInputText, stagedFileName, docCategory);
    stageDraftForReview(draft);
  };

  const handleConfirmImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewDraft) return;

    const now = new Date().toISOString();
    const sourceChannel = docCategory === 'email_eml' ? 'email_review' : 'document_import';
    let createdSummary = '';

    let resolvedMemId = targetMembershipId;
    if (!resolvedMemId && reviewDraft.detectedKind === 'membership_card') {
      const createdMem = await saveMembership(db, {
        programmeName: reviewDraft.programmeName,
        category: 'airlines',
        membershipNumber: reviewDraft.membershipNumber || 'Not specified',
        accountHolderName:
          reviewDraft.passengerName || familyMembers[0]?.fullName || 'Primary Member',
        familyMemberId: familyMembers[0]?.id || 'fam_primary',
        tierStatus: 'Member',
        currencyUnit: 'Points',
        openingBalance: Math.max(0, reviewDraft.pointsDelta || 0),
        earningRules: '',
        expiryRuleType: 'inactivity_months',
        inactivityMonths: 24,
        isFamilyPooled: false,
        estimatedInrPerUnit: 0.5,
        isArchived: false,
        source: sourceChannel,
        lastSyncedAt: now,
        attachments: [],
      });
      resolvedMemId = createdMem.id;
      createdSummary = `Created membership ${createdMem.programmeName}`;
    }

    if (reviewDraft.detectedKind === 'flight_booking') {
      await saveTravelRecord(
        db,
        {
          kind: 'flight',
          membershipId: resolvedMemId || undefined,
          familyMemberId: familyMembers[0]?.id,
          passengerName:
            reviewDraft.passengerName || familyMembers[0]?.fullName || 'Primary Member',
          loyaltyProgrammeUsed: reviewDraft.programmeName,
          bookingReference: reviewDraft.bookingReference,
          airline: reviewDraft.airlineOrHotelName || reviewDraft.programmeName,
          flightNumber: reviewDraft.flightNumber || 'Flight',
          departureAirport: reviewDraft.departureAirport || 'DEP',
          arrivalAirport: reviewDraft.arrivalAirport || 'ARR',
          travelDate: reviewDraft.travelOrCheckInDate || todayIso(),
          pointsEarned: Math.max(0, reviewDraft.pointsDelta || 0),
          pointsRedeemed: 0,
          source: sourceChannel,
          importedAt: now,
        },
        Boolean(resolvedMemId) && (reviewDraft.pointsDelta || 0) > 0
      );
      createdSummary = `Imported flight ${reviewDraft.flightNumber || ''} (${
        reviewDraft.bookingReference || 'No PNR'
      })`;
    } else if (reviewDraft.detectedKind === 'hotel_booking') {
      const checkIn = reviewDraft.travelOrCheckInDate || todayIso();
      const checkOut = reviewDraft.checkOutDate || checkIn;
      await saveTravelRecord(
        db,
        {
          kind: 'hotel',
          membershipId: resolvedMemId || undefined,
          familyMemberId: familyMembers[0]?.id,
          passengerName:
            reviewDraft.passengerName || familyMembers[0]?.fullName || 'Primary Member',
          loyaltyProgrammeUsed: reviewDraft.programmeName,
          bookingReference: reviewDraft.bookingReference,
          hotelName: reviewDraft.airlineOrHotelName || reviewDraft.programmeName,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          nightsStayed: daysBetween(checkIn, checkOut),
          pointsEarned: Math.max(0, reviewDraft.pointsDelta || 0),
          pointsRedeemed: 0,
          source: sourceChannel,
          importedAt: now,
        },
        Boolean(resolvedMemId) && (reviewDraft.pointsDelta || 0) > 0
      );
      createdSummary = `Imported hotel stay (${reviewDraft.programmeName})`;
    } else if (reviewDraft.detectedKind === 'voucher') {
      await saveVoucherOrBenefit(db, {
        membershipId: resolvedMemId || undefined,
        familyMemberId: familyMembers[0]?.id,
        isSharedFamily: false,
        recordKind: 'voucher',
        category: 'free_night',
        name: reviewDraft.voucherName || `${reviewDraft.programmeName} Reward Voucher`,
        issuingProgramme: reviewDraft.programmeName,
        code: reviewDraft.bookingReference,
        monetaryValueInr: reviewDraft.voucherValueInr,
        isGuaranteedCashValue: false,
        issueDate: todayIso(),
        expiryDate: reviewDraft.expiryDate || todayIso(),
        conditions: reviewDraft.summaryNotes,
        status: 'available',
        totalUses: 1,
        remainingUses: 1,
        source: sourceChannel,
      });
      createdSummary = `Imported voucher "${reviewDraft.voucherName || reviewDraft.programmeName}"`;
    } else if (reviewDraft.detectedKind === 'points_statement' && resolvedMemId && reviewDraft.pointsDelta) {
      await addPointsTransactionWithBatches(db, {
        transaction: {
          membershipId: resolvedMemId,
          date: reviewDraft.travelOrCheckInDate || todayIso(),
          type: reviewDraft.pointsDelta >= 0 ? 'earned' : 'redeemed',
          pointsDelta: reviewDraft.pointsDelta,
          relatedActivity: reviewDraft.summaryNotes,
          earningSource: 'Imported Statement',
          sourceChannel,
        },
        batchExpiryDate: reviewDraft.pointsDelta > 0 ? reviewDraft.expiryDate : undefined,
      });
      createdSummary = `Imported ${reviewDraft.pointsDelta} points statement entry`;
    } else if (!createdSummary) {
      createdSummary = `Confirmed document metadata (${reviewDraft.programmeName})`;
    }

    await db.importedDocuments.put({
      id: createId('imp'),
      fileName: stagedFileName,
      documentCategory: docCategory,
      sourceChannel,
      extractedDraft: reviewDraft,
      reviewStatus: 'confirmed',
      createdRecordSummary: createdSummary,
      uploadedAt: now,
      reviewedAt: now,
    });

    await recordAudit(db, 'IMPORT_CONFIRMED', 'import', createdSummary);
    setReviewDraft(null);
    setRawInputText('');
    showToast(createdSummary);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Sync Centre & Document Import
        </h1>
        <p className="text-xs sm:text-sm text-ink-secondary">
          Extract bookings, statements, and vouchers with mandatory confirmation—no unsafe scraping
          or password sharing.
        </p>
      </div>

      {/* Security & Integration Honesty Banner */}
      <div className="rounded-card bg-white border border-border p-4 flex items-start gap-3 text-xs">
        <Lock className="w-4 h-4 text-teal-dark shrink-0 mt-0.5" />
        <div className="space-y-1 text-ink-secondary">
          <div className="font-bold text-navy">
            Zero-Scraping & Zero-Credential Security Policy
          </div>
          <p className="leading-relaxed">
            Rewards Hub never asks for banking passwords, airline PINs, OTPs, or card CVVs, and
            never pretends an unsupported airline or bank is syncing in the background. Imported
            emails and documents are always staged for your explicit confirmation before saving.
          </p>
        </div>
      </div>

      {/* Functional Local Email & Document Extraction Workbench */}
      <section className="rh-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-navy">
              Import Email (.eml), Statement PDF, or Booking Confirmation
            </h2>
            <p className="text-xs text-ink-secondary">
              Runs locally in your browser. Nothing is saved until you verify the extracted fields.
            </p>
          </div>
        </div>

        {/* Sample Templates for Quick Verification */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Load Sample to Test Parser:
          </span>
          {SAMPLE_EMAIL_TEMPLATES.map((tpl) => (
            <button
              key={tpl.fileName}
              type="button"
              onClick={() => {
                setDocCategory(tpl.category);
                setStagedFileName(tpl.fileName);
                setRawInputText(tpl.content);
                const draft = extractStructuredDraftFromText(
                  tpl.content,
                  tpl.fileName,
                  tpl.category
                );
                stageDraftForReview(draft);
              }}
              className="px-2.5 py-1 rounded-lg bg-canvas-subtle hover:bg-border text-xs font-semibold text-navy transition-colors"
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="sync-doc-category" className="rh-label">
              Document Category
            </label>
            <select
              id="sync-doc-category"
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value as DocumentImportCategory)}
              className="rh-input"
            >
              <option value="email_eml">Booking / Loyalty Email (.eml or pasted text)</option>
              <option value="booking_confirmation">Flight / Hotel Confirmation</option>
              <option value="statement_pdf">Loyalty / Credit Card Statement (PDF / Text)</option>
              <option value="reward_certificate">Reward Voucher / Free-Night Certificate</option>
              <option value="membership_card">Membership Card Details</option>
              <option value="screenshot">Screenshot / Manual Review</option>
            </select>
          </div>

          <div>
            <span className="rh-label">Upload File (.eml, .txt, .pdf, image)</span>
            <label className="rh-btn-secondary w-full cursor-pointer text-xs py-2.5">
              <Upload className="w-4 h-4 text-teal" />
              <span>Choose File from Device</span>
              <input
                type="file"
                accept=".eml,.txt,.csv,.pdf,image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div>
          <label htmlFor="sync-raw-text" className="rh-label">
            Or Paste Email / Statement Text
          </label>
          <textarea
            id="sync-raw-text"
            rows={4}
            value={rawInputText}
            onChange={(e) => setRawInputText(e.target.value)}
            placeholder="Paste flight confirmation email, hotel reservation, voucher code, or loyalty statement text here..."
            className="rh-input font-mono text-xs"
          />
        </div>

        <div className="flex justify-end">
          <button
            id="sync-extract-review-btn"
            type="button"
            onClick={handleParseText}
            className="rh-btn-primary text-xs"
          >
            <FileText className="w-4 h-4" />
            <span>Extract & Review Fields</span>
          </button>
        </div>
      </section>

      {/* MANDATORY REVIEW & CONFIRMATION SCREEN */}
      {reviewDraft && (
        <form
          onSubmit={handleConfirmImport}
          className="rh-card p-5 border-2 border-teal space-y-4 bg-teal-tint/20"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="rh-badge bg-teal text-white">Review Required Before Saving</span>
              <h3 className="text-base font-bold text-navy mt-1">
                Verify Extracted Information ({stagedFileName})
              </h3>
              <p className="text-xs text-ink-secondary">{reviewDraft.confidenceNote}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="rh-label">Record Type</label>
              <select
                value={reviewDraft.detectedKind}
                onChange={(e) =>
                  setReviewDraft({
                    ...reviewDraft,
                    detectedKind: e.target.value as ExtractedImportDraft['detectedKind'],
                  })
                }
                className="rh-input"
              >
                <option value="flight_booking">Flight Booking</option>
                <option value="hotel_booking">Hotel Stay</option>
                <option value="points_statement">Points Transaction</option>
                <option value="voucher">Reward Voucher / Certificate</option>
                <option value="membership_card">New Membership Account</option>
              </select>
            </div>

            <div>
              <label className="rh-label">Programme / Brand</label>
              <input
                type="text"
                value={reviewDraft.programmeName}
                onChange={(e) =>
                  setReviewDraft({ ...reviewDraft, programmeName: e.target.value })
                }
                className="rh-input"
              />
            </div>

            <div>
              <label className="rh-label">Link Existing Vault Membership</label>
              <select
                value={targetMembershipId}
                onChange={(e) => setTargetMembershipId(e.target.value)}
                className="rh-input"
              >
                <option value="">Do not link / Standalone</option>
                {memberships.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.programmeName} ({m.accountHolderName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="rh-label">Booking Ref / Code</label>
              <input
                type="text"
                value={reviewDraft.bookingReference || ''}
                onChange={(e) =>
                  setReviewDraft({ ...reviewDraft, bookingReference: e.target.value })
                }
                className="rh-input font-mono"
              />
            </div>
            <div>
              <label className="rh-label">Points Earned / Delta</label>
              <input
                type="number"
                value={reviewDraft.pointsDelta ?? ''}
                onChange={(e) =>
                  setReviewDraft({
                    ...reviewDraft,
                    pointsDelta: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="rh-input tabular-nums"
              />
            </div>
            <div>
              <label className="rh-label">Travel / Statement Date</label>
              <input
                type="date"
                value={reviewDraft.travelOrCheckInDate || ''}
                onChange={(e) =>
                  setReviewDraft({ ...reviewDraft, travelOrCheckInDate: e.target.value })
                }
                className="rh-input"
              />
            </div>
            <div>
              <label className="rh-label">Expiry / Checkout Date</label>
              <input
                type="date"
                value={
                  reviewDraft.detectedKind === 'hotel_booking'
                    ? reviewDraft.checkOutDate || ''
                    : reviewDraft.expiryDate || ''
                }
                onChange={(e) =>
                  setReviewDraft(
                    reviewDraft.detectedKind === 'hotel_booking'
                      ? { ...reviewDraft, checkOutDate: e.target.value }
                      : { ...reviewDraft, expiryDate: e.target.value }
                  )
                }
                className="rh-input"
              />
            </div>
          </div>

          {reviewDraft.detectedKind === 'flight_booking' && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="rh-label">Flight Number</label>
                <input
                  type="text"
                  value={reviewDraft.flightNumber || ''}
                  onChange={(e) =>
                    setReviewDraft({ ...reviewDraft, flightNumber: e.target.value })
                  }
                  className="rh-input font-mono"
                />
              </div>
              <div>
                <label className="rh-label">Departure IATA</label>
                <input
                  type="text"
                  value={reviewDraft.departureAirport || ''}
                  onChange={(e) =>
                    setReviewDraft({ ...reviewDraft, departureAirport: e.target.value })
                  }
                  className="rh-input font-mono uppercase"
                />
              </div>
              <div>
                <label className="rh-label">Arrival IATA</label>
                <input
                  type="text"
                  value={reviewDraft.arrivalAirport || ''}
                  onChange={(e) =>
                    setReviewDraft({ ...reviewDraft, arrivalAirport: e.target.value })
                  }
                  className="rh-input font-mono uppercase"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-teal/20">
            <button
              type="button"
              onClick={() => setReviewDraft(null)}
              className="rh-btn-secondary text-xs"
            >
              Discard Draft
            </button>
            <button id="sync-confirm-save-btn" type="submit" className="rh-btn-teal text-xs">
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm & Save to Vault</span>
            </button>
          </div>
        </form>
      )}

      {/* External Connectors Architecture & Honest Availability Directory */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-navy">
          External Service Connectors & Support Status
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rh-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-navy">
                <Mail className="w-4 h-4 text-teal-dark" />
                <span>Gmail API (Google OAuth 2.0)</span>
              </div>
              <span className="rh-badge bg-amber-tint text-amber-dark">
                Requires Cloud Backend
              </span>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              In this local-first PWA mode, OAuth secrets are never embedded in client code. Deploy
              the included Supabase backend (`supabase/schema.sql`) with `gmail.readonly` OAuth to
              poll flight, hotel, and voucher emails automatically—or upload `.eml` emails above
              today.
            </p>
          </div>

          <div className="rh-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-navy">
                <ShieldAlert className="w-4 h-4 text-navy" />
                <span>Indian Banking & Account Aggregator (AA)</span>
              </div>
              <span className="rh-badge bg-canvas-subtle text-ink-secondary">
                Spend & Renewal Scope
              </span>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Authorised RBI Account Aggregator FIPs expose deposit/statement transactions, annual
              fee dates, and spend milestones—they do not expose proprietary loyalty point balances
              (e.g., SmartBuy / Amex MR). Use monthly statement import for points reconciliation.
            </p>
          </div>
        </div>

        {/* Programme Sync Transparency Table */}
        <div className="rh-card overflow-hidden">
          <div className="px-4 py-3 bg-canvas border-b border-border text-xs font-bold text-navy">
            Programme Sync Capability Matrix
          </div>
          <div className="divide-y divide-border max-h-72 overflow-y-auto">
            {PROGRAMME_CATALOG.slice(0, 12).map((prog) => (
              <div
                key={prog.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div className="font-semibold text-ink">{prog.name}</div>
                <div className="text-ink-secondary sm:text-right max-w-md">
                  {prog.syncStatusExplanation}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sync & Import History */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-navy">
          Import & Verification History ({importedDocuments.length})
        </h2>
        {importedDocuments.length === 0 ? (
          <div className="rh-card p-5 text-xs text-ink-secondary">
            No imported emails or documents yet. Every confirmed import records its source file and
            verification timestamp here.
          </div>
        ) : (
          <div className="rh-card divide-y divide-border overflow-hidden">
            {importedDocuments.map((doc) => (
              <div key={doc.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-navy">{doc.createdRecordSummary}</div>
                  <div className="text-ink-secondary mt-0.5">
                    Source: <span className="font-mono">{doc.fileName}</span> • Channel:{' '}
                    {doc.sourceChannel.replace('_', ' ')}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="rh-badge bg-teal-tint text-teal-dark capitalize">
                    {doc.reviewStatus}
                  </span>
                  <div className="text-ink-muted mt-1">{formatDateTimeHuman(doc.reviewedAt)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
