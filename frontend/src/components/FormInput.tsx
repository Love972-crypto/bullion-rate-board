type FormInputProps = {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  placeholder?: string;
};

export function FormInput({ label, value, onChange, type = 'text', min, max, step, required, placeholder }: FormInputProps) {
  return (
    <label className="grid gap-1.5 text-sm font-medium text-slate-700">
      <span>{label}</span>
      <input
        className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-bullion-gold focus:ring-2 focus:ring-bullion-gold/20"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        type={type}
        min={min}
        max={max}
        step={step}
        required={required}
        placeholder={placeholder}
      />
    </label>
  );
}
