import type { ReactNode } from "react";

/** One titled group of settings. Every tab is built from these so they look alike. */
export function SettingsSection({
  title,
  description,
  aside,
  children,
}: {
  title: string;
  description?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-raised/50 p-4 sm:p-5">
      <div className="mb-3.5 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-sm font-semibold text-stone-100">{title}</h3>
          {description && <p className="mt-0.5 font-khmer text-[13px] leading-relaxed text-stone-400">{description}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
