import { zodResolver } from "@hookform/resolvers/zod";
import type { TFunction } from "i18next";
import { ArrowLeft, ArrowRight, Building2, Home, Laptop } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { useFiltersMeta, useStoreProfile } from "../api/hooks";
import { ChipInput } from "../components/ChipInput";
import { CvDropzone } from "../components/CvDropzone";
import { errorMessage } from "../i18n/errors";
import { useFormat } from "../i18n/useFormat";
import { loadDraft, saveDraft, type Draft } from "../state/profile";
import styles from "./Start.module.css";

type StartT = TFunction<["start", "common"]>;

// Mirrors ProfileInput / RecommendationInput limits in backend/src/sortivra/api/schemas.py.
// Built from `t` so every validation message is in the active language.
function makeSchema(t: StartT) {
  return z
    .object({
      skills: z.array(z.string().min(1).max(80)).max(60, t("validation.skillsMax", { max: 60 })),
      experience_years: z
        .number({ invalid_type_error: t("validation.yearsType") })
        .min(0, t("validation.yearsMin"))
        .max(60, t("validation.yearsMax", { max: 60 })),
      target_roles: z.array(z.string().min(1).max(120)).max(20, t("validation.rolesMax", { max: 20 })),
      summary: z.string().max(1000, t("validation.summaryMax", { max: 1000 })),
      preferred_locations: z.array(z.string()).max(20, t("validation.citiesMax", { max: 20 })),
      preferred_work_modes: z.array(z.enum(["onsite", "hybrid", "remote"])),
      k: z.number().int().min(1, t("validation.kMin")).max(50, t("validation.kMax", { max: 50 })),
      consent: z.boolean(),
    })
    .refine((d) => d.skills.length > 0 || d.target_roles.length > 0, {
      path: ["target_roles"],
      message: t("validation.needSomething"),
    });
}
type Form = z.infer<ReturnType<typeof makeSchema>>;

const STEPS = [
  { key: "skills", fields: ["skills"] as const },
  { key: "experience", fields: ["experience_years", "target_roles", "summary"] as const },
  { key: "preferences", fields: ["preferred_locations", "preferred_work_modes", "k", "consent"] as const },
] satisfies { key: "skills" | "experience" | "preferences"; fields: readonly string[] }[];

const MODES = [
  { value: "onsite", icon: Building2 },
  { value: "hybrid", icon: Laptop },
  { value: "remote", icon: Home },
] as const;

const K_OPTIONS = [5, 10, 20, 50];

export function Start() {
  const { t, i18n } = useTranslation(["start", "common"]);
  const format = useFormat();
  const navigate = useNavigate();
  const draft = useMemo(loadDraft, []);
  const [step, setStep] = useState(0);
  const meta = useFiltersMeta();
  const store = useStoreProfile();
  const schemaRef = useRef<ReturnType<typeof makeSchema>>(makeSchema(t));
  schemaRef.current = makeSchema(t);
  // a stable resolver that always reads the current-language schema
  const resolver: Resolver<Form> = (values, context, options) => zodResolver(schemaRef.current)(values, context, options);
  const { control, handleSubmit, trigger, setFocus, watch, setValue, getValues, getFieldState, register, formState } = useForm<Form>({
    resolver,
    defaultValues: {
      skills: draft.skills,
      experience_years: draft.experience_years ?? 0,
      target_roles: draft.target_roles,
      summary: draft.summary ?? "",
      preferred_locations: draft.preferred_locations,
      preferred_work_modes: draft.preferred_work_modes,
      k: draft.k,
      consent: draft.consent,
    },
    shouldFocusError: true,
  });
  const errors = formState.errors;

  // switching language re-validates visible errors so their text follows the new language
  useEffect(() => {
    const failing = Object.keys(errors) as (keyof Form)[];
    if (failing.length) void trigger(failing, { shouldFocus: false });
  }, [i18n.language]);

  // keep the draft in sessionStorage as the user types, so Back, refresh and "Edit profile" all keep it
  useEffect(() => {
    const sub = watch((values) => saveDraft({ ...loadDraft(), ...(values as Partial<Draft>) }));
    return () => sub.unsubscribe();
  }, [watch]);

  useEffect(() => {
    document.getElementById("step-heading")?.focus();
  }, [step]);

  const next = async () => {
    const fields = [...STEPS[step].fields];
    const ok = await trigger(fields as (keyof Form)[], { shouldFocus: false });
    if (!ok) {
      // PRD 4.3: focus moves to the first invalid field
      const first = fields.find((f) => getFieldState(f as keyof Form).error);
      setFocus((first ?? fields[0]) as keyof Form);
      return;
    }
    setStep((s) => Math.min(2, s + 1));
  };

  const submit = handleSubmit(
    async (values) => {
      const current = loadDraft();
      const profile = {
        skills: values.skills,
        experience_years: values.experience_years,
        target_roles: values.target_roles,
        preferred_locations: values.preferred_locations,
        preferred_work_modes: values.preferred_work_modes,
        summary: values.summary.trim() || null,
      };
      try {
        const stored = await store.mutateAsync({ ...profile, consent_stored: values.consent, candidate_id: current.candidate_id });
        saveDraft({ ...current, ...values, candidate_id: stored.candidate_id });
        navigate("/matching");
      } catch {
        /* the error is shown below the button */
      }
    },
    (invalid) => {
      // a refine error on target_roles lives on step 2
      if (invalid.target_roles || invalid.experience_years || invalid.summary) setStep(1);
      else if (invalid.skills) setStep(0);
    },
  );

  // cities: the VALUE sent to the API is the original dataset string; the label is translated
  const locationOptions = useMemo(
    () => (meta.data?.locations ?? []).map((facet) => ({ value: facet.value, label: format.label("location", facet.value) })),
    [meta.data, format],
  );
  const years = watch("experience_years");
  const yearsText = years === 0 ? t("experience.yearsNone") : t("experience.yearsValue", { count: years });

  return (
    <div className={styles.wrap}>
      <div className={`page ${styles.layout}`}>
        <aside className={styles.intro}>
          <p className="eyebrow">{t("intro.eyebrow")}</p>
          <h1>{t("intro.title")}</h1>
          <p>{t("intro.text")}</p>
          <ol className={styles.stepper} aria-label={t("intro.progress")}>
            {STEPS.map((s, i) => (
              <li key={s.key} data-state={i < step ? "done" : i === step ? "current" : "todo"} aria-current={i === step ? "step" : undefined}>
                <span className={styles.stepNo}>{i + 1}</span>
                <span>{t(`steps.${s.key}`)}</span>
              </li>
            ))}
          </ol>
        </aside>

        <form className={`card ${styles.form}`} onSubmit={submit} noValidate>
          <p className={styles.stepCount}>{t("stepCount", { current: step + 1, total: 3 })}</p>
          <h2 id="step-heading" tabIndex={-1}>
            {t(`steps.${STEPS[step].key}`)}
          </h2>

          {step === 0 && (
            <div className={styles.split}>
              <CvDropzone
                onParsed={(result) => {
                  const merged = [...new Set([...getValues("skills"), ...result.skills])].slice(0, 60);
                  setValue("skills", merged, { shouldDirty: true });
                  if (result.years_estimate != null) setValue("experience_years", Math.min(60, result.years_estimate));
                }}
                onTypeInstead={() => setFocus("skills")}
              />
              <div className={styles.or} aria-hidden="true">
                {t("skills.or")}
              </div>
              <Controller
                control={control}
                name="skills"
                render={({ field }) => (
                  <ChipInput
                    ref={field.ref}
                    label={t("skills.label")}
                    hint={t("skills.hint")}
                    placeholder={t("skills.placeholder")}
                    values={field.value}
                    onChange={field.onChange}
                    source={{ kind: "skills" }}
                    max={60}
                    error={errors.skills?.message}
                  />
                )}
              />
            </div>
          )}

          {step === 1 && (
            <div className={styles.stack}>
              <div className="field">
                <label className="field-label" htmlFor="years">
                  <span>{t("experience.years")}: </span>
                  <strong className={styles.years}>{yearsText}</strong>
                </label>
                <input
                  id="years"
                  type="range"
                  min={0}
                  max={30}
                  step={0.5}
                  className={styles.slider}
                  style={{ ["--fill" as string]: `${(Math.min(30, years) / 30) * 100}%` }}
                  aria-invalid={Boolean(errors.experience_years)}
                  aria-valuetext={yearsText}
                  {...register("experience_years", { valueAsNumber: true })}
                />
                <div className={styles.sliderScale} aria-hidden="true">
                  <span>0</span>
                  <span>10</span>
                  <span>20</span>
                  <span>30+</span>
                </div>
                {errors.experience_years && <p className="field-error">{errors.experience_years.message}</p>}
              </div>
              <Controller
                control={control}
                name="target_roles"
                render={({ field }) => (
                  <ChipInput
                    ref={field.ref}
                    label={t("experience.roles")}
                    hint={t("experience.rolesHint")}
                    placeholder={t("experience.rolesPlaceholder")}
                    values={field.value}
                    onChange={field.onChange}
                    source={{ kind: "titles" }}
                    max={20}
                    error={errors.target_roles?.message}
                  />
                )}
              />
              <div className="field">
                <label className="field-label" htmlFor="summary">
                  <span>{t("experience.summary")}</span> <span className="field-hint">{t("experience.optional")}</span>
                </label>
                <p className="field-hint" id="summary-hint">
                  {t("experience.summaryHint")}
                </p>
                <textarea
                  id="summary"
                  className="input"
                  maxLength={1000}
                  aria-describedby="summary-hint"
                  aria-invalid={Boolean(errors.summary)}
                  placeholder={t("experience.summaryPlaceholder")}
                  {...register("summary")}
                />
                {errors.summary && <p className="field-error">{errors.summary.message}</p>}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className={styles.stack}>
              <Controller
                control={control}
                name="preferred_locations"
                render={({ field }) => (
                  <ChipInput
                    ref={field.ref}
                    label={t("prefs.cities")}
                    hint={meta.isError ? t("prefs.citiesError") : t("prefs.citiesHint")}
                    placeholder={t("prefs.citiesPlaceholder")}
                    values={field.value}
                    onChange={field.onChange}
                    source={{ options: locationOptions }}
                    display={(value) => format.label("location", value)}
                    allowFree={false}
                    max={20}
                    error={errors.preferred_locations?.message}
                  />
                )}
              />
              <Controller
                control={control}
                name="preferred_work_modes"
                render={({ field }) => (
                  <fieldset className={styles.fieldset}>
                    <legend className="field-label">{t("prefs.workMode")}</legend>
                    <p className="field-hint">{t("prefs.workModeHint")}</p>
                    <div className={styles.toggles}>
                      {MODES.map(({ value, icon: Icon }) => {
                        const on = field.value.includes(value);
                        return (
                          <button
                            key={value}
                            type="button"
                            ref={value === "onsite" ? field.ref : undefined}
                            className={styles.toggle}
                            aria-pressed={on}
                            onClick={() => field.onChange(on ? field.value.filter((v) => v !== value) : [...field.value, value])}
                          >
                            <Icon size={18} aria-hidden="true" /> <span>{format.label("work_mode", value)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}
              />
              <Controller
                control={control}
                name="k"
                render={({ field }) => (
                  <fieldset className={styles.fieldset}>
                    <legend className="field-label">{t("prefs.k")}</legend>
                    <div className={styles.segmented} role="radiogroup" aria-label={t("prefs.kGroup")}>
                      {K_OPTIONS.map((k) => (
                        <label key={k} data-on={field.value === k}>
                          <input type="radio" name="k" value={k} checked={field.value === k} onChange={() => field.onChange(k)} ref={k === 10 ? field.ref : undefined} />
                          <span>{t("prefs.top", { count: k })}</span>
                        </label>
                      ))}
                    </div>
                    {errors.k && <p className="field-error">{errors.k.message}</p>}
                  </fieldset>
                )}
              />
              <label className={styles.consent}>
                <input type="checkbox" {...register("consent")} />
                <span>
                  <strong>{t("prefs.consent")}</strong>
                  <span className="field-hint">{t("prefs.consentHint")}</span>
                </span>
              </label>
            </div>
          )}

          <div className={styles.actions}>
            {step > 0 ? (
              <button type="button" className="btn btn-secondary" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft size={18} aria-hidden="true" /> <span>{t("common:actions.back")}</span>
              </button>
            ) : (
              <span />
            )}
            {step < 2 ? (
              // distinct keys: reusing one <button> and flipping its type mid-click would submit the form early
              <button key="next" type="button" className="btn" onClick={next}>
                <span>{t("common:actions.next")}</span> <ArrowRight size={18} aria-hidden="true" />
              </button>
            ) : (
              <button key="submit" type="submit" className="btn btn-accent btn-lg" disabled={store.isPending}>
                <span>{store.isPending ? t("prefs.saving") : t("prefs.submit")}</span> <ArrowRight size={18} aria-hidden="true" />
              </button>
            )}
          </div>
          {store.isError && (
            <p className="field-error" role="alert">
              {t("prefs.saveError", { reason: errorMessage(store.error) })}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
