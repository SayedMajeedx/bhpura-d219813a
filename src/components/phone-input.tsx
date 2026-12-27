import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CountryFlag } from "@/components/ui/country-flag";
import { countryName } from "@/lib/home-country";
import { pageLanguage } from "@/lib/page-language";
import {
  DEFAULT_PHONE_COUNTRY,
  PHONE_COUNTRIES,
  phoneCountry,
  phoneDigits,
  phoneField,
  phoneProblem,
  phoneProblemText,
} from "@/lib/phone";

/**
 * A phone number with its country: the store's own country first and chosen, the rest under it.
 * What is typed may be local, or a whole number with its code (a phone's autofill gives one), and
 * goes out as `+<code><digits>`. `check` says what is wrong once the field is left, not at every
 * key. The country chosen before any digit is typed is kept (it went back to +973).
 */
export function PhoneInput({
  value,
  onChange,
  onBlur,
  placeholder,
  className,
  id,
  name,
  home = DEFAULT_PHONE_COUNTRY,
  required = false,
  check = false,
  mark = null,
}: {
  value: string | null | undefined;
  onChange: (fullE164: string) => void;
  onBlur?: (value: string) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  name?: string;
  /** The store's own country (`homeCountryOf`). */
  home?: string;
  required?: boolean;
  check?: boolean;
  /** What the form says is wrong with it, shown while the field has no word of its own. */
  mark?: string | null;
}) {
  const lang = pageLanguage();
  const [chosen, setChosen] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const field = phoneField(value, home);
  const iso = field.local ? field.iso : (chosen ?? field.iso);
  const countries = useMemo(
    () => [...PHONE_COUNTRIES].sort((a, b) => Number(b.iso === home) - Number(a.iso === home)),
    [home],
  );

  const emit = (nextIso: string, typed: string) => {
    const text = typed.trim();
    const dial = phoneCountry(nextIso).dial;
    // A whole number, pasted or filled in by the phone: it says its own country.
    if (text.startsWith("+") || /^(00|٠٠)/.test(text)) return onChange(`+${phoneDigits(text)}`);
    const digits = text
      .replace(/[^\d٠-٩۰-۹]/g, "")
      .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) % 16));
    if (!digits) return onChange("");
    const lengths = phoneCountry(nextIso).lengths;
    const whole =
      digits.startsWith(dial) &&
      digits.length > Math.max(...lengths) &&
      lengths.includes(digits.length - dial.length);
    onChange(whole ? `+${digits}` : `+${dial}${digits}`);
  };

  const problem = check && left && (required || field.local) ? phoneProblem(value, home) : null;
  const said = problem ? phoneProblemText(problem, lang) : mark;
  const noteId = id ? `${id}-problem` : undefined;

  return (
    <div className={className}>
      {/* The code sits left of the number in every language, as a number is read. */}
      <div className="flex gap-2" dir="ltr">
        <Select
          name={name ? `${name}-country-code` : undefined}
          value={iso}
          onValueChange={(next) => {
            setChosen(next);
            emit(next, field.local);
          }}
        >
          <SelectTrigger
            aria-label={lang === "ar" ? "رمز الدولة" : "Country code"}
            className="h-11 w-auto shrink-0 gap-1.5"
          >
            <SelectValue>
              <span className="flex items-center gap-1.5">
                <CountryFlag code={iso} className="h-3.5 w-5 shrink-0 rounded-2xs object-cover" />
                <span>+{phoneCountry(iso).dial}</span>
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {countries.map((country) => (
              <SelectItem key={country.iso} value={country.iso}>
                <span className="flex items-center gap-2">
                  <CountryFlag
                    code={country.iso}
                    className="h-3.5 w-5 shrink-0 rounded-2xs object-cover"
                  />
                  <span>{countryName(country.iso, lang)}</span>
                  <span className="text-muted-foreground" dir="ltr">
                    +{country.dial}
                  </span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          id={id}
          name={name}
          className="h-11 min-w-0 flex-1 text-left"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required={required}
          aria-invalid={said ? true : undefined}
          aria-describedby={said ? noteId : undefined}
          placeholder={placeholder}
          value={field.local}
          onChange={(e) => {
            setLeft(false);
            emit(iso, e.target.value);
          }}
          onBlur={() => {
            setLeft(true);
            onBlur?.(value ?? "");
          }}
        />
      </div>
      {said && (
        <p id={noteId} role="alert" className="mt-1 text-xs text-destructive">
          {said}
        </p>
      )}
    </div>
  );
}
