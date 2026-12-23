import React, { useState } from 'react';
import { Check, Copy, Scale } from 'lucide-react';

const MIT_LICENSE_TEXT = `MIT License

Copyright (c) 2026 Wideway Studio (Ranchi, Jharkhand · https://wideway-studio.vercel.app/)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

export const LicensePage: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(MIT_LICENSE_TEXT);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-12">
      <header className="space-y-3 border-b border-black/[0.07] pb-8">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0071E3]">
          <Scale className="h-4 w-4" />
          <span>Open Source License</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl">
          MIT License
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73]">
          <span className="font-mono text-[#1D1D1F]">@wideway-studio/next-watch</span> is released
          under the permissive MIT License.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          {
            title: 'Permissions',
            accent: '#248A3D',
            items: ['Commercial use', 'Modification', 'Distribution', 'Private use'],
          },
          {
            title: 'Conditions',
            accent: '#0071E3',
            items: ['Include license notice', 'Include copyright notice'],
          },
          {
            title: 'Limitations',
            accent: '#9A6700',
            items: ['No liability', 'No warranty'],
          },
        ].map((group) => (
          <div key={group.title} className="apple-card rounded-[20px] p-5">
            <h2
              className="text-xs font-semibold uppercase tracking-[0.05em]"
              style={{ color: group.accent }}
            >
              {group.title}
            </h2>
            <ul className="mt-3 space-y-1.5 text-xs text-[#1D1D1F]">
              {group.items.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="apple-card overflow-hidden rounded-[22px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] bg-[#FBFBFD] px-4 py-3 sm:px-5">
          <span className="break-all font-mono text-xs font-medium text-[#6E6E73]">
            packages/wid-way-next-watch/LICENSE
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#0071E3] hover:text-[#0077ED]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy License'}
          </button>
        </div>
        <pre className="overflow-x-auto whitespace-pre-wrap bg-white p-4 font-mono text-[11px] leading-relaxed text-[#1D1D1F] sm:p-6 sm:text-xs">
          {MIT_LICENSE_TEXT}
        </pre>
      </section>
    </div>
  );
};
