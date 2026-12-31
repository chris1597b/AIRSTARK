import React from 'react';
import { CAREERS, STUDY_CYCLES, UNIVERSITIES } from '../data/studentOptions.ts';
import type { StudentDetails } from '../services/profileService.ts';
import { SelectField, TextField } from './ui.tsx';

interface Props {
  value: StudentDetails;
  onChange: (value: StudentDetails) => void;
}

const asOptions = (names: string[]) => names.map((name) => ({ value: name, label: name }));

export const NameField: React.FC<Props> = ({ value, onChange }) => (
  <TextField
    label="Nombre completo"
    placeholder="Nombres y apellidos"
    autoComplete="name"
    required
    minLength={2}
    maxLength={120}
    value={value.fullName}
    onChange={(fullName) => onChange({ ...value, fullName })}
  />
);

/** Universidad, ciclo y carrera. Los usan el registro y la edición de perfil. */
export const AcademicFields: React.FC<Props> = ({ value, onChange }) => (
  <>
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="Universidad"
        placeholder="Selecciona tu universidad"
        options={asOptions(UNIVERSITIES)}
        otherLabel="Otra universidad"
        value={value.university}
        onChange={(university) => onChange({ ...value, university })}
      />
      <SelectField
        label="Año/Ciclo de estudio"
        placeholder="Selecciona tu ciclo"
        options={STUDY_CYCLES}
        value={value.studyCycle}
        onChange={(studyCycle) => onChange({ ...value, studyCycle })}
      />
    </div>
    <SelectField
      label="Carrera"
      placeholder="Selecciona tu carrera"
      options={asOptions(CAREERS)}
      otherLabel="Otra carrera"
      value={value.career}
      onChange={(career) => onChange({ ...value, career })}
    />
  </>
);
