import React from 'react';
import { CheckCircle2, FileText, ShieldCheck, X } from 'lucide-react';
import {
  getPartnerTermsSections,
  PARTNER_TERMS_EFFECTIVE_DATE,
  PARTNER_TERMS_VERSION,
} from '../data/partnerTerms';

interface PartnerTermsModalProps {
  platformFeeRate: number;
  showAcceptButton?: boolean;
  alreadyAccepted?: boolean;
  onAccept?: () => void;
  onClose: () => void;
}

export const PartnerTermsModal: React.FC<PartnerTermsModalProps> = ({
  platformFeeRate,
  showAcceptButton = false,
  alreadyAccepted = false,
  onAccept,
  onClose,
}) => {
  const sections = getPartnerTermsSections(platformFeeRate);

  return (
    <div
      className="fixed inset-0 z-[10000] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Syarat dan Kebijakan Mitra SewaKlikAja"
    >
      <div className="bg-white w-full sm:max-w-2xl max-h-[82vh] sm:max-h-[88vh] rounded-2xl sm:rounded-xl border border-slate-200 flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 mt-0.5">
              <FileText className="w-4 h-4 text-teal-700" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Syarat &amp; Kebijakan Mitra SewaKlikAja
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Versi {PARTNER_TERMS_VERSION} · Berlaku mulai {PARTNER_TERMS_EFFECTIVE_DATE}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup syarat dan kebijakan"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-4 text-sm text-slate-700 leading-relaxed">
          <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-teal-950">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <p>
              Untuk menjaga keamanan transaksi di Manado &amp; sekitarnya, setiap calon mitra wajib mengunggah foto identitas (KTP/SIM) asli dan melewati verifikasi admin sebelum toko dapat menayangkan barang.
            </p>
          </div>

          <div className="space-y-4">
            {sections.map((section) => (
              <section
                key={section.number}
                className="border border-slate-200 rounded-xl p-4 space-y-2"
              >
                <h3 className="font-display text-sm font-bold text-slate-900">
                  <span className="text-teal-700 mr-1.5 tabular-nums">{section.number}.</span>
                  {section.title}
                </h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600 list-disc pl-5">
                  {section.points.map((point, idx) => (
                    <li key={idx}>{point}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <p className="text-xs text-slate-500 pt-1">
            Dengan menyetujui dokumen ini, sistem akan mencatat versi kebijakan ({PARTNER_TERMS_VERSION}) beserta waktu persetujuan Anda sebagai bukti resmi pendaftaran mitra SewaKlikAja.
          </p>
        </div>

        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-t border-slate-200 bg-white flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Tutup
          </button>
          {showAcceptButton && onAccept && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{alreadyAccepted ? 'Sudah Disetujui' : 'Saya Mengerti & Setuju'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
