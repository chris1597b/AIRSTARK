import React, { useEffect, useId, useRef, useState } from 'react';

/** Piezas visuales compartidas por las pantallas de acceso y perfil. */

const FIELD =
  'w-full rounded-2xl border border-white/15 bg-[#0d161f] px-4 py-3 text-[15px] text-white placeholder:text-gray-500 ' +
  'outline-none transition-colors focus:border-teal-400 focus:ring-1 focus:ring-teal-400';

const Label: React.FC<{ htmlFor: string; children: React.ReactNode }> = ({ htmlFor, children }) => (
  <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold text-gray-200">{children}</label>
);

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  label: string;
  onChange: (value: string) => void;
};

export const TextField: React.FC<InputProps> = ({ label, onChange, ...input }) => {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <input id={id} className={FIELD} onChange={(e) => onChange(e.target.value)} {...input} />
    </div>
  );
};

export const PasswordField: React.FC<InputProps & { hint?: string }> = ({ label, onChange, hint, ...input }) => {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <input
          id={id}
          className={`${FIELD} pr-12`}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...input}
          type={shown ? 'text' : 'password'}
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-label={shown ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={shown}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-2xl text-gray-300 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {shown && <path strokeLinecap="round" d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1 text-[12.5px] text-slate-400">{hint}</p>}
    </div>
  );
};

interface SelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  options: { value: string; label: string }[];
  /** Si se indica, añade una última opción que abre un campo de texto libre. */
  otherLabel?: string;
}

const OTHER = '__otra__';

export const SelectField: React.FC<SelectProps> = ({ label, value, onChange, placeholder, options, otherLabel }) => {
  const id = useId();
  const [choseOther, setChoseOther] = useState(false);
  const isOther = Boolean(otherLabel) && (choseOther || (value !== '' && !options.some((o) => o.value === value)));
  return (
    <div className="min-w-0">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <select
          id={id}
          required
          value={isOther ? OTHER : value}
          onChange={(e) => {
            const other = e.target.value === OTHER;
            setChoseOther(other);
            onChange(other ? '' : e.target.value);
          }}
          className={`${FIELD} cursor-pointer appearance-none truncate pr-10 ${value || isOther ? '' : 'text-slate-400'}`}
        >
          <option value="" disabled>{placeholder}</option>
          {options.map((o) => <option key={o.value} value={o.value} className="text-white">{o.label}</option>)}
          {otherLabel && <option value={OTHER} className="text-white">{otherLabel}</option>}
        </select>
        <svg className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 9l7 7 7-7" />
        </svg>
      </div>
      {isOther && (
        <input
          className={`${FIELD} mt-2`}
          aria-label={`${label}: escribe el nombre`}
          placeholder="Escribe el nombre"
          required
          minLength={2}
          maxLength={80}
          autoFocus={choseOther}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
};

export const PrimaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }> = ({
  busy, children, disabled, ...button
}) => (
  <button
    disabled={busy || disabled}
    className="w-full rounded-2xl bg-teal-400 px-6 py-3.5 text-[15px] font-bold text-[#04121a] shadow-[0_0_24px_rgba(20,184,166,0.25)] transition-colors hover:bg-teal-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
    {...button}
  >
    {busy ? 'Un momento…' : children}
  </button>
);

export const LinkButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', ...button }) => (
  <button
    type="button"
    className={`rounded font-semibold text-teal-400 hover:text-teal-300 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400 disabled:text-slate-500 disabled:no-underline ${className}`}
    {...button}
  />
);

export const Notice: React.FC<{ tone: 'error' | 'info'; children: React.ReactNode }> = ({ tone, children }) => {
  const ref = useRef<HTMLParagraphElement>(null);
  // En pantallas pequeñas el aviso puede quedar fuera de la vista.
  useEffect(() => { ref.current?.scrollIntoView({ block: 'nearest' }); }, [children]);
  return (
  <p
    ref={ref}
    role={tone === 'error' ? 'alert' : 'status'}
    className={`m-0 rounded-2xl border px-4 py-3 text-[14px] leading-relaxed ${
      tone === 'error' ? 'border-red-500/40 bg-red-950/40 text-red-200' : 'border-teal-500/40 bg-teal-950/40 text-teal-100'
    }`}
  >
    {children}
  </p>
  );
};
