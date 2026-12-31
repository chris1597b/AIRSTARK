# Acceso y perfil del estudiante

## Flujo

1. **Registro con correo**: nombre, correo, contraseña, universidad, ciclo, carrera y consentimiento. Supabase envía un enlace; sin confirmarlo no hay sesión.
2. **Google**: tras volver de Google, la app pide los datos que faltan antes de entrar.
3. **Entrada a la app**: requiere sesión y perfil completo (`canEnter` en `src/App.tsx`). El modo invitado ya no existe.
4. **Carga**: en cada ingreso, `LoadingScreen` cubre la app hasta descargar los modelos 3D (`usePreload`) y los datos de Inicio.

Los datos viven en `student_profiles` (`supabase/migrations/0007_student_profiles.sql`). Un trigger crea la fila al registrarse. `learning_level` se calcula desde el ciclo:

| Ciclo | Nivel |
|---|---|
| 1 a 4 | `basico` |
| 5 a 8 | `intermedio` |
| 9 a 12, internado, egresado, docente | `avanzado` |

Para personalizar contenido: `useAppStore((s) => s.studentProfile?.learning_level)`.

Si cambia la Política de Privacidad, sube `PRIVACY_VERSION` en `src/features/auth/data/studentOptions.ts`: la app volverá a pedir el consentimiento.

## Pantalla de carga

`src/shared/ui/LoadingScreen.tsx` muestra avance real y se retira cuando el módulo avisa que está listo:

| Dónde | Qué espera |
|---|---|
| Ingreso e Inicio | Archivos de `public/anatomy/`, progreso, repasos y racha |
| Anatomía | Mensajes `airstark:progress` y `airstark:ready` del atlas |
| Evaluación | Sesiones del docente y fuente de iconos |

Si una descarga falla, o pasan 25 segundos sin avance, ofrece salir de la espera. Al añadir un modelo a `public/anatomy/models/`, súmalo a `ATLAS_FILES` (`src/shared/hooks/usePreload.ts`) y a `KB` (`public/anatomy/index.html`).

## Docentes: quién entra a Evaluación

Solo las cuentas con `student_profiles.is_teacher = true` (`supabase/migrations/0008_teacher_access.sql`). La app oculta el módulo a los demás y la base de datos rechaza sus lecturas y escrituras. Elegir "Docente" como ciclo en el registro no da acceso, y el usuario no puede cambiar su propia autorización.

Para autorizar o retirar a alguien, con la cuenta ya creada: Supabase → Table Editor → `student_profiles` → su fila → `is_teacher`. O en el SQL Editor:

```sql
update public.student_profiles set is_teacher = true where email = 'correo@ejemplo.com';
```

La persona lo ve al recargar la página. Al retirar la autorización no se borran sus sesiones. Los alumnos que se unen a una sesión no la necesitan.

`test-fase1-e2e-auth.mjs` y `test-fase2-student-flow.mjs` crean sesiones: sus usuarios QA necesitan `is_teacher = true` mientras se ejecutan.

## Configuración para producción (panel de Supabase)

**1. SMTP propio (obligatorio).** Authentication → Emails → SMTP Settings. El servicio incluido solo envía a los miembros de la organización y con un límite muy bajo por hora. Después, ajusta el límite en Authentication → Rate Limits.

**2. Direcciones.** Authentication → URL Configuration: *Site URL* con el dominio de producción; en *Redirect URLs*, ese dominio y `http://localhost:3000`.

**3. Plantillas de correo.** Con estos enlaces, confirmar funciona aunque el correo se abra en otro dispositivo.

*Confirm sign up*:

```html
<h2>Confirma tu correo</h2>
<p>Gracias por registrarte en AIRSTARK. Confirma tu correo para entrar:</p>
<p><a href="{{ .SiteURL }}/?token_hash={{ .TokenHash }}&type=signup">Confirmar mi correo</a></p>
<p>Si no creaste esta cuenta, ignora este mensaje.</p>
```

*Reset password*:

```html
<h2>Crea una contraseña nueva</h2>
<p><a href="{{ .SiteURL }}/?token_hash={{ .TokenHash }}&type=recovery">Cambiar mi contraseña</a></p>
<p>Si no lo pediste, ignora este mensaje.</p>
```

**4. Contraseñas.** Authentication → Sign In / Providers → Email: mínimo 8 caracteres, igual que el formulario.

**5. Variable `VITE_PRIVACY_CONTACT`** en el hosting, con el correo para solicitudes sobre datos personales.
