import { ExternalLink, FileText, Scale } from 'lucide-react';
import { useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';

const PRODUCTION_LICENSES = [
  {
    name: 'body-muscles',
    license: 'Apache-2.0',
    attribution: 'Copyright 2024 Ivan Vulović',
  },
  {
    name: '@fontsource-variable/inter',
    license: 'SIL OFL-1.1',
    attribution: 'Copyright 2016 The Inter Project Authors',
  },
  {
    name: 'dexie & dexie-react-hooks',
    license: 'Apache-2.0',
    attribution: 'Copyright (c) 2014-2017 David Fahlander',
  },
  {
    name: 'firebase',
    license: 'Apache-2.0',
    attribution: 'Copyright Google LLC',
  },
  {
    name: 'lucide-react',
    license: 'ISC',
    attribution: 'Copyright (c) 2013-2022 Cole Bemis / Lucide Contributors',
  },
  {
    name: 'react & react-dom',
    license: 'MIT',
    attribution: 'Copyright (c) Meta Platforms, Inc. and affiliates.',
  },
  {
    name: 'react-router-dom',
    license: 'MIT',
    attribution: 'Copyright (c) React Training LLC / Remix Software Inc. / Shopify Inc.',
  },
  {
    name: 'recharts',
    license: 'MIT',
    attribution: 'Copyright (c) 2015-present recharts',
  },
  {
    name: 'zustand',
    license: 'MIT',
    attribution: 'Copyright (c) 2019 Paul Henschel',
  },
] as const;

export function LegalAboutCard() {
  const [licensesOpen, setLicensesOpen] = useState(false);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3 text-xs">
      <div className="flex items-center gap-2">
        <Scale className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
        <h2 className="font-bold uppercase tracking-wider text-[#8E8EA0]">
          About, Privacy &amp; Legal
        </h2>
      </div>

      <div className="rounded-xl bg-[#1B1B24]/60 p-3 text-[#8E8EA0] leading-relaxed space-y-1">
        <div className="font-semibold text-[#F4F4F7]">Privacy &amp; Local-First</div>
        <p>
          Workouts, templates, exercises, and bodyweight logs remain strictly on your device in
          browser IndexedDB. TrainHeavy uses no analytics, advertising, or tracking cookies.
          Optional Cloud Sync connects only to a Firebase project that you explicitly configure.
          Static hosting is provided by GitHub Pages.
        </p>
      </div>

      <div className="rounded-xl bg-[#1B1B24]/60 p-3 text-[#8E8EA0] leading-relaxed space-y-1">
        <div className="font-semibold text-[#F4F4F7]">Fitness &amp; No-Warranty Disclaimer</div>
        <p>
          TrainHeavy is a free personal workout logbook provided &ldquo;as is&rdquo; under the MIT
          License without warranties of any kind. It does not provide medical, health, or
          professional training advice — exercise safely and at your own risk. Browser storage can
          be cleared by your OS or browser, so back up your data regularly.
        </p>
      </div>

      <div className="rounded-xl bg-[#1B1B24]/60 p-3 text-[#8E8EA0] leading-relaxed space-y-1">
        <div className="font-semibold text-[#F4F4F7]">Open-Source Attribution</div>
        <p>
          Anatomical muscle maps use <span className="text-[#C4C4D0]">body-muscles</span>{' '}
          (Apache-2.0, &copy; 2024 Ivan Vulović). Typography uses{' '}
          <span className="text-[#C4C4D0]">Inter Variable</span> (SIL OFL-1.1).
        </p>
      </div>

      <Button
        variant="secondary"
        size="sm"
        className="w-full"
        onClick={() => setLicensesOpen(true)}
      >
        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
        View Open-Source Licenses &amp; Notices
      </Button>

      <BottomSheet
        open={licensesOpen}
        onClose={() => setLicensesOpen(false)}
        title="Open-Source Licenses"
        subtitle="Third-party notices & attribution"
        maxHeightClass="max-h-[85dvh]"
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-white/[0.08] bg-[#1B1B24]/70 p-3 space-y-1">
            <div className="font-bold text-[#F4F4F7]">TrainHeavy</div>
            <div className="text-[#8E8EA0]">
              v{__APP_VERSION__} &middot; MIT License &middot; &copy; 2026 Filip Haza
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#1B1B24]/70 p-3 space-y-2">
            <div className="font-bold text-[#F4F4F7]">Apache-2.0 NOTICE (body-muscles)</div>
            <pre className="whitespace-pre-wrap rounded-lg bg-[#09090B]/70 p-2.5 font-mono text-[11px] leading-relaxed text-[#C4C4D0]">
              {`Body Muscles\nCopyright 2024 Ivan Vulović\n\nThis product includes software developed by Ivan Vulović.\nhttps://github.com/vulovix/body-muscles`}
            </pre>
            <p className="text-[#8E8EA0] leading-relaxed">
              Modification notice: TrainHeavy splits compound SVG subpaths exported by{' '}
              <span className="font-mono text-[#C4C4D0]">body-muscles</span> at runtime in{' '}
              <span className="font-mono text-[#C4C4D0]">src/domain/bodyPaths.ts</span> and maps
              segments to its 18-muscle taxonomy in{' '}
              <span className="font-mono text-[#C4C4D0]">src/domain/muscles.ts</span>.
            </p>
          </div>

          <div className="space-y-2">
            <div className="font-bold uppercase tracking-wider text-[11px] text-[#8E8EA0]">
              Direct Production Libraries
            </div>
            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#1B1B24]/50">
              {PRODUCTION_LICENSES.map((pkg) => (
                <div key={pkg.name} className="px-3 py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#F4F4F7]">{pkg.name}</span>
                    <span className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold text-[#60A5FA]">
                      {pkg.license}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#8E8EA0]">{pkg.attribution}</div>
                </div>
              ))}
            </div>
          </div>

          <a
            href={`${import.meta.env.BASE_URL}THIRD_PARTY_LICENSES.txt`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-white/[0.08] bg-[#1B1B24] px-3 text-xs font-semibold text-[#F4F4F7] transition-colors hover:bg-[#23232F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Open Full License Texts (.txt)
          </a>
        </div>
      </BottomSheet>
    </section>
  );
}
