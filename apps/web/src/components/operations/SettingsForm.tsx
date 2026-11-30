'use client';

import type { SettingsDto, SettingsInput } from '@bakery/contracts';
import { useState } from 'react';
import { Button, Checkbox, Field, Input } from '@/components/ui';
import { WEEKDAY_LABELS, minuteFromInput, percentFromPermille, permilleFromPercent, timeInputValue } from './times';

interface SettingsFormProps {
  settings: SettingsDto;
  saving: boolean;
  error: string | null;
  onSave: (input: SettingsInput) => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-brand-700">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsForm({ settings, saving, error, onSave }: SettingsFormProps) {
  const [openFrom, setOpenFrom] = useState(timeInputValue(settings.openingMinute));
  const [openTo, setOpenTo] = useState(timeInputValue(settings.closingMinute));
  const [openDays, setOpenDays] = useState<number[]>(settings.openWeekdays);
  const [planCutoff, setPlanCutoff] = useState(timeInputValue(settings.planCutoffMinute));
  const [orderReminder, setOrderReminder] = useState(
    timeInputValue(settings.orderReminderMinute),
  );
  const [orderDeadline, setOrderDeadline] = useState(
    timeInputValue(settings.orderDeadlineMinute),
  );
  const [prepFrom, setPrepFrom] = useState(timeInputValue(settings.prepWindowStartMinute));
  const [prepTo, setPrepTo] = useState(timeInputValue(settings.prepWindowEndMinute));
  const [horizonDays, setHorizonDays] = useState(String(settings.horizonDays));
  const [seasonalHorizonDays, setSeasonalHorizonDays] = useState(
    String(settings.seasonalHorizonDays),
  );
  const [onlineMaxLineQty, setOnlineMaxLineQty] = useState(String(settings.onlineMaxLineQty));
  const [onlineMaxTotalQty, setOnlineMaxTotalQty] = useState(String(settings.onlineMaxTotalQty));
  const [sameDayLeadMinutes, setSameDayLeadMinutes] = useState(
    String(settings.sameDayLeadMinutes),
  );
  const [noShowGraceMinutes, setNoShowGraceMinutes] = useState(
    String(settings.noShowGraceMinutes),
  );
  const [noShowBlockThreshold, setNoShowBlockThreshold] = useState(
    String(settings.noShowBlockThreshold),
  );
  const [noShowWindowDays, setNoShowWindowDays] = useState(String(settings.noShowWindowDays));
  const [walkinSafety, setWalkinSafety] = useState(
    percentFromPermille(settings.walkinSafetyPermille),
  );
  const [laborEfficiency, setLaborEfficiency] = useState(
    percentFromPermille(settings.laborEfficiencyPermille),
  );
  const [targetMargin, setTargetMargin] = useState(
    percentFromPermille(settings.targetMarginPermille),
  );
  const [supplierName, setSupplierName] = useState(settings.supplierName);
  const [supplierEmail, setSupplierEmail] = useState(settings.supplierEmail);
  const [contactPhone, setContactPhone] = useState(settings.contactPhone);
  const [address, setAddress] = useState(settings.address);

  const submit = () => {
    onSave({
      timezone: settings.timezone,
      openWeekdays: [...openDays].sort((a, b) => a - b),
      openingMinute: minuteFromInput(openFrom),
      closingMinute: minuteFromInput(openTo),
      planCutoffMinute: minuteFromInput(planCutoff),
      orderReminderMinute: minuteFromInput(orderReminder),
      orderDeadlineMinute: minuteFromInput(orderDeadline),
      prepWindowStartMinute: minuteFromInput(prepFrom),
      prepWindowEndMinute: minuteFromInput(prepTo),
      sameDayLeadMinutes: Number(sameDayLeadMinutes) || 0,
      noShowGraceMinutes: Number(noShowGraceMinutes) || 0,
      noShowBlockThreshold: Number(noShowBlockThreshold) || 1,
      noShowWindowDays: Number(noShowWindowDays) || 1,
      horizonDays: Number(horizonDays) || 1,
      seasonalHorizonDays: Number(seasonalHorizonDays) || 1,
      onlineMaxLineQty: Number(onlineMaxLineQty) || 1,
      onlineMaxTotalQty: Number(onlineMaxTotalQty) || 1,
      walkinSafetyPermille: permilleFromPercent(walkinSafety),
      laborEfficiencyPermille: permilleFromPercent(laborEfficiency),
      targetMarginPermille: permilleFromPercent(targetMargin),
      supplierName,
      supplierEmail,
      contactPhone,
      address,
    });
  };

  return (
    <div className="space-y-6">
      <Section title="Otevírací doba">
        <div className="flex flex-wrap gap-3">
          <Field label="Otevírá od" htmlFor="settings-open-from">
            <Input
              id="settings-open-from"
              type="time"
              value={openFrom}
              onChange={(event) => setOpenFrom(event.target.value)}
              className="w-36"
            />
          </Field>
          <Field label="Zavírá v" htmlFor="settings-open-to">
            <Input
              id="settings-open-to"
              type="time"
              value={openTo}
              onChange={(event) => setOpenTo(event.target.value)}
              className="w-36"
            />
          </Field>
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-neutral-800">Otevřené dny</p>
          <div className="flex flex-wrap gap-3">
            {[1, 2, 3, 4, 5, 6, 7].map((weekday) => (
              <label key={weekday} className="flex min-h-11 items-center gap-2 text-base">
                <Checkbox
                  checked={openDays.includes(weekday)}
                  onChange={(event) =>
                    setOpenDays((current) =>
                      event.target.checked
                        ? [...current, weekday]
                        : current.filter((day) => day !== weekday),
                    )
                  }
                />
                {WEEKDAY_LABELS[weekday]}
              </label>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Uzávěrky">
        <div className="flex flex-wrap gap-3">
          <Field label="Uzávěrka plánu" htmlFor="settings-plan-cutoff">
            <Input
              id="settings-plan-cutoff"
              type="time"
              value={planCutoff}
              onChange={(event) => setPlanCutoff(event.target.value)}
              className="w-36"
            />
          </Field>
          <Field label="Připomínka objednávky" htmlFor="settings-order-reminder">
            <Input
              id="settings-order-reminder"
              type="time"
              value={orderReminder}
              onChange={(event) => setOrderReminder(event.target.value)}
              className="w-36"
            />
          </Field>
          <Field label="Termín objednávky" htmlFor="settings-order-deadline">
            <Input
              id="settings-order-deadline"
              type="time"
              value={orderDeadline}
              onChange={(event) => setOrderDeadline(event.target.value)}
              className="w-36"
            />
          </Field>
        </div>
      </Section>

      <Section title="Příprava den předem">
        <div className="flex flex-wrap gap-3">
          <Field label="Okno od" htmlFor="settings-prep-from">
            <Input
              id="settings-prep-from"
              type="time"
              value={prepFrom}
              onChange={(event) => setPrepFrom(event.target.value)}
              className="w-36"
            />
          </Field>
          <Field label="Okno do" htmlFor="settings-prep-to">
            <Input
              id="settings-prep-to"
              type="time"
              value={prepTo}
              onChange={(event) => setPrepTo(event.target.value)}
              className="w-36"
            />
          </Field>
        </div>
      </Section>

      <Section title="Rezervace">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Horizont (dny)" htmlFor="settings-horizon">
            <Input
              id="settings-horizon"
              type="number"
              min={1}
              value={horizonDays}
              onChange={(event) => setHorizonDays(event.target.value)}
            />
          </Field>
          <Field label="Sezónní horizont (dny)" htmlFor="settings-seasonal-horizon">
            <Input
              id="settings-seasonal-horizon"
              type="number"
              min={1}
              value={seasonalHorizonDays}
              onChange={(event) => setSeasonalHorizonDays(event.target.value)}
            />
          </Field>
          <Field label="Lhůta na dnešek (min)" htmlFor="settings-same-day-lead">
            <Input
              id="settings-same-day-lead"
              type="number"
              min={0}
              value={sameDayLeadMinutes}
              onChange={(event) => setSameDayLeadMinutes(event.target.value)}
            />
          </Field>
          <Field label="Online max. ks na položku" htmlFor="settings-online-line">
            <Input
              id="settings-online-line"
              type="number"
              min={1}
              value={onlineMaxLineQty}
              onChange={(event) => setOnlineMaxLineQty(event.target.value)}
            />
          </Field>
          <Field label="Online max. ks celkem" htmlFor="settings-online-total">
            <Input
              id="settings-online-total"
              type="number"
              min={1}
              value={onlineMaxTotalQty}
              onChange={(event) => setOnlineMaxTotalQty(event.target.value)}
            />
          </Field>
          <Field label="Nevyzvednutí – lhůta (min)" htmlFor="settings-noshow-grace">
            <Input
              id="settings-noshow-grace"
              type="number"
              min={0}
              value={noShowGraceMinutes}
              onChange={(event) => setNoShowGraceMinutes(event.target.value)}
            />
          </Field>
          <Field label="Nevyzvednutí – práh" htmlFor="settings-noshow-threshold">
            <Input
              id="settings-noshow-threshold"
              type="number"
              min={1}
              value={noShowBlockThreshold}
              onChange={(event) => setNoShowBlockThreshold(event.target.value)}
            />
          </Field>
          <Field label="Nevyzvednutí – okno (dny)" htmlFor="settings-noshow-window">
            <Input
              id="settings-noshow-window"
              type="number"
              min={1}
              value={noShowWindowDays}
              onChange={(event) => setNoShowWindowDays(event.target.value)}
            />
          </Field>
        </div>
      </Section>

      <Section title="Plánování">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Pojistka pultu (%)" htmlFor="settings-walkin-safety">
            <Input
              id="settings-walkin-safety"
              type="number"
              step={0.1}
              min={0}
              value={walkinSafety}
              onChange={(event) => setWalkinSafety(event.target.value)}
            />
          </Field>
          <Field label="Efektivita práce (%)" htmlFor="settings-labor-efficiency">
            <Input
              id="settings-labor-efficiency"
              type="number"
              step={0.1}
              min={0}
              value={laborEfficiency}
              onChange={(event) => setLaborEfficiency(event.target.value)}
            />
          </Field>
          <Field label="Cílová marže (%)" htmlFor="settings-target-margin">
            <Input
              id="settings-target-margin"
              type="number"
              step={0.1}
              min={0}
              max={99.9}
              value={targetMargin}
              onChange={(event) => setTargetMargin(event.target.value)}
            />
          </Field>
        </div>
      </Section>

      <Section title="Dodavatel a kontakt">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Dodavatel" htmlFor="settings-supplier-name">
            <Input
              id="settings-supplier-name"
              value={supplierName}
              onChange={(event) => setSupplierName(event.target.value)}
            />
          </Field>
          <Field label="E-mail dodavatele" htmlFor="settings-supplier-email">
            <Input
              id="settings-supplier-email"
              value={supplierEmail}
              onChange={(event) => setSupplierEmail(event.target.value)}
            />
          </Field>
          <Field label="Telefon" htmlFor="settings-contact-phone">
            <Input
              id="settings-contact-phone"
              value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
            />
          </Field>
          <Field label="Adresa" htmlFor="settings-address">
            <Input
              id="settings-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          </Field>
        </div>
      </Section>

      {error ? <p className="text-sm text-bad-600">{error}</p> : null}
      <Button onClick={submit} loading={saving}>
        Uložit nastavení
      </Button>
    </div>
  );
}
