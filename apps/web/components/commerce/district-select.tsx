"use client";

import { useTranslations } from "next-intl";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFormat } from "@/hooks/use-format";
import { districtsByDivision } from "./commerce-utils";

export interface DistrictSelectProps {
  value: string | null | undefined;
  onValueChange: (code: string) => void;
  placeholder?: string;
  /** District codes to hide (e.g. districts that already have an override). */
  exclude?: readonly string[];
  invalid?: boolean;
  size?: "sm" | "md";
  id?: string;
  disabled?: boolean;
  "aria-describedby"?: string;
}

/** All 64 districts grouped by division, labelled in the UI language. */
export function DistrictSelect({ value, onValueChange, placeholder, exclude = [], invalid, size, id, disabled, ...aria }: DistrictSelectProps) {
  const t = useTranslations("orders.districts");
  const { locale } = useFormat();
  return (
    <Select value={value ?? undefined} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger id={id} size={size} invalid={invalid} aria-describedby={aria["aria-describedby"]}>
        <SelectValue placeholder={placeholder ?? t("placeholder")} />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        {districtsByDivision().map(({ division, districts }) => {
          const visible = districts.filter((d) => !exclude.includes(d.code));
          if (!visible.length) return null;
          return (
            <SelectGroup key={division}>
              <SelectLabel>{t(`divisions.${division}`)}</SelectLabel>
              {visible.map((d) => (
                <SelectItem key={d.code} value={d.code}>
                  {locale === "bn" ? d.bn : d.en}
                </SelectItem>
              ))}
            </SelectGroup>
          );
        })}
      </SelectContent>
    </Select>
  );
}
