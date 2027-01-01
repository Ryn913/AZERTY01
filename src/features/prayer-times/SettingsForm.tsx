import { useEffect, useId, useState, type ReactNode } from 'react'
import { formatDay } from '../../lib/formatDay'
import { addDays, METHODS, PRAYERS, type Prayer } from './prayerTimes'
import { RAMADAN_START } from './ramadan'
import { DEFAULT_SETTINGS, loadSettings, MAX_MINUTES, saveSettings, type Settings } from './settings'

const FRANCE_METHODS: [Settings['method'], string][] = [
  ['angle12', '12° : Fajr plus tard, Isha plus tôt'],
  ['angle15', '15° : entre les deux'],
  ['angle18', '18° : Fajr plus tôt, Isha plus tard'],
]

const COUNTRY_METHODS: [Settings['method'], string][] = [
  ['algeria', 'Algérie'],
  ['morocco', 'Maroc'],
  ['tunisia', 'Tunisie'],
]

const PRAYER_LABELS: Record<Prayer, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Iftar (Maghrib)',
  isha: 'Isha',
}

const START_SHIFTS: [number, string][] = [
  [-1, 'un jour avant'],
  [0, 'date annoncée'],
  [1, 'un jour après'],
]

const suhoorMinutes = Array.from({ length: MAX_MINUTES + 1 }, (_, index) => index)
const prayerMinutes = Array.from({ length: 2 * MAX_MINUTES + 1 }, (_, index) => index - MAX_MINUTES)

function formatShift(minutes: number) {
  if (minutes === 0) return '0 min'
  return `${minutes > 0 ? '+' : '−'}${Math.abs(minutes)} min`
}

type SelectFieldProps = {
  label: string
  value: string | number
  onChange: (value: string) => void
  /** Place le choix à côté du nom au lieu de dessous. */
  inline?: boolean
  children: ReactNode
}

function SelectField({ label, value, onChange, inline = false, children }: SelectFieldProps) {
  const id = useId()
  return (
    <div className={inline ? 'flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5' : 'mt-5'}>
      <label htmlFor={id} className="font-semibold text-night">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`max-w-full rounded-lg border-2 border-slate bg-white px-3 py-3 text-night ${inline ? '' : 'mt-2 block w-full'}`}
      >
        {children}
      </select>
    </div>
  )
}

export function SettingsForm() {
  const [settings, setSettings] = useState(loadSettings)
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null)

  // Une confirmation s'efface seule. Une erreur reste affichée.
  useEffect(() => {
    if (!message || message.isError) return
    const timer = setTimeout(() => setMessage(null), 5000)
    return () => clearTimeout(timer)
  }, [message])

  const save = (changed: Settings, success: string) => {
    if (saveSettings(changed)) {
      setSettings(changed)
      setMessage({ text: success, isError: false })
    } else {
      setMessage({
        text: 'Les réglages n’ont pas pu être enregistrés. Vérifier que le navigateur autorise le stockage, puis réessayer.',
        isError: true,
      })
    }
  }
  const change = (changes: Partial<Settings>) =>
    save({ ...settings, ...changes }, 'Réglages enregistrés sur cet appareil.')

  const methodOption = ([method, label]: [Settings['method'], string]) => (
    <option key={method} value={method}>
      {label}
    </option>
  )

  return (
    <section className="mt-10 border-t border-moon pt-8">
      <h2 className="text-xl font-bold text-night">Horaires</h2>
      <p className="mt-1">
        Pour suivre le calendrier de sa mosquée, choisir d’abord la méthode, puis ajuster les
        minutes.
      </p>

      <SelectField
        label="Méthode de calcul"
        value={settings.method}
        onChange={(value) => {
          if (value in METHODS) change({ method: value as Settings['method'] })
        }}
      >
        <optgroup label="France, selon la mosquée">{FRANCE_METHODS.map(methodOption)}</optgroup>
        <optgroup label="Autres pays">{COUNTRY_METHODS.map(methodOption)}</optgroup>
      </SelectField>

      <h3 className="mt-8 font-bold text-night">Minutes</h3>
      <div className="mt-2">
        <SelectField
          inline
          label="Fin du suhoor"
          value={settings.suhoorMargin}
          onChange={(value) => change({ suhoorMargin: Number(value) })}
        >
          {suhoorMinutes.map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes === 0 ? 'Au Fajr' : `${minutes} min avant le Fajr`}
            </option>
          ))}
        </SelectField>
        {PRAYERS.map((prayer) => (
          <SelectField
            key={prayer}
            inline
            label={PRAYER_LABELS[prayer]}
            value={settings.adjustments[prayer] ?? 0}
            onChange={(value) =>
              change({ adjustments: { ...settings.adjustments, [prayer]: Number(value) } })
            }
          >
            {prayerMinutes.map((minutes) => (
              <option key={minutes} value={minutes}>
                {formatShift(minutes)}
              </option>
            ))}
          </SelectField>
        ))}
      </div>

      <SelectField
        label="Premier jour du Ramadan"
        value={settings.startShift}
        onChange={(value) => change({ startShift: Number(value) })}
      >
        {START_SHIFTS.map(([shift, label]) => (
          <option key={shift} value={shift}>
            {formatDay(addDays(RAMADAN_START, shift))} ({label})
          </option>
        ))}
      </SelectField>

      <button
        type="button"
        onClick={() =>
          save(DEFAULT_SETTINGS, 'Réglages d’origine remis. La ville n’a pas changé.')
        }
        className="mt-8 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
      >
        Remettre les réglages d’origine
      </button>
      {/* Reste visible au-dessus de la barre, même quand on change un réglage en haut de l'écran. */}
      <div aria-live="polite" className="sticky bottom-24 mt-4">
        {message && (
          <p className="rounded-lg bg-night px-4 py-3 text-base text-white">{message.text}</p>
        )}
      </div>
    </section>
  )
}
