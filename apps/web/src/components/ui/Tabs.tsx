'use client';

export interface TabItem {
  id: string;
  label: string;
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: TabItem[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2 border-b border-brand-100 pb-2">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={`min-h-11 rounded-md px-3 text-base font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
            active === tab.id ? 'bg-brand-600 text-white' : 'text-brand-700 hover:bg-brand-100'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
