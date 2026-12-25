import { CountryFlag } from "@/components/ui/country-flag";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { countryName, HOME_COUNTRY_CHOICES } from "@/lib/home-country";

/** The country the store is in: what checkout calls local, and the address it asks for. */
export function HomeCountryField({
  home,
  isAr,
  onChange,
}: {
  home: string;
  isAr: boolean;
  onChange: (country: string) => void;
}) {
  const lang = isAr ? "ar" : "en";
  return (
    <Select value={home} onValueChange={onChange}>
      <SelectTrigger
        aria-label={isAr ? "بلد المتجر" : "Store country"}
        className="h-9 w-auto min-w-40 bg-background text-xs"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {HOME_COUNTRY_CHOICES.map((country) => (
          <SelectItem key={country.code} value={country.code}>
            <span className="flex items-center gap-2">
              <CountryFlag
                code={country.code}
                className="h-3 w-4.5 shrink-0 rounded-2xs object-cover"
              />
              <span>{countryName(country.code, lang)}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
