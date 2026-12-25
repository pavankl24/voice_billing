// "What do you sell?": the shop's types, more than one allowed (a kirana that also
// runs a small darshini). Types that aren't ready yet show as "coming soon".
import { SHOP_TYPES, type ShopType } from "../data/packs";
import { CheckDraw } from "./fx";
import { haptic } from "./motion";

export default function ShopTypePicker({ value, onChange }: { value: ShopType[]; onChange: (v: ShopType[]) => void }) {
  const toggle = (id: ShopType) => {
    haptic(8);
    onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  };
  return (
    <div className="shop-types" role="group" aria-label="Shop type: choose one or more">
      {SHOP_TYPES.map((t) => {
        const on = value.includes(t.id);
        return (
          <button
            key={t.id}
            type="button"
            className={`shop-type ${on ? "on" : ""}`}
            role="checkbox"
            aria-checked={on}
            aria-disabled={!t.ready}
            disabled={!t.ready}
            onClick={() => t.ready && toggle(t.id)}
          >
            <span className="grow">
              <span className="st-name">{t.en}</span>
            </span>
            {t.ready ? (
              <span className="tick-box" aria-hidden>{on && <CheckDraw size={18} ring={false} />}</span>
            ) : (
              <span className="soon">Coming soon</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
