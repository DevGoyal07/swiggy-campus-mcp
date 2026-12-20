import { Bike } from "lucide-react";

/** The prototype's own mark. Deliberately not Swiggy's logo. */
export const Brand = () => (
  <span className="flex items-center gap-2.5 text-[22px] font-extrabold tracking-tight text-brand-deep">
    <span aria-hidden className="grid size-10 place-items-center rounded-[13px] bg-brand-deep text-white"><Bike size={24} strokeWidth={2.2} /></span>
    Swiggy Campus
  </span>
);
