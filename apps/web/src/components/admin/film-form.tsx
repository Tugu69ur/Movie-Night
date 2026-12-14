"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import {
  describeError,
  useCreateFilm,
  useDeleteFilm,
  useSetFilmCategories,
  useSlugAvailable,
  useUpdateFilm,
} from "@movienight/api";
import {
  accessLevelSchema,
  filmInputSchema,
  type Category,
  type FilmDetail,
  type FilmInput,
  type FilmStatus,
} from "@movienight/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/lib/routes";
import { slugify } from "@/lib/slug";
import { localizeValidationMessage } from "@/lib/validation";
import { CategoryMultiSelect } from "./category-multi-select";
import { Field, Select, TextArea, TextInput, describedBy } from "./field";
import { ImageUploadField } from "./image-upload-field";
import { VideoUploadField, type VideoValue } from "./video-upload-field";

/**
 * The film form, for both `new` and `edit`.
 *
 * One component rather than two: the two screens differ only in what they start from and which
 * mutation they end in, and duplicating twenty fields to express that is how a create form
 * quietly loses the field the edit form gained.
 *
 * Validation is `filmInputSchema` itself — the same schema `createFilm` parses before it writes —
 * wired in through `zodResolver`. There is no second, form-shaped copy of the rules to drift
 * (CLAUDE.md rule 2).
 */
export function FilmForm({
  categories,
  film,
  videoProvider = "stub",
}: {
  categories: readonly Category[];
  film?: FilmDetail;
  /**
   * Which provider this deployment uploads through, read on the server and passed down because a
   * Client Component cannot read `process.env`. It decides the upload field's copy and what a new
   * film's `video_provider` starts as; an existing film keeps whatever it was uploaded with.
   */
  videoProvider?: FilmInput["video_provider"];
}) {
  const router = useRouter();
  const toast = useToast();
  const editing = film !== undefined;

  const createFilm = useCreateFilm();
  const updateFilm = useUpdateFilm();
  const deleteFilm = useDeleteFilm();
  const setCategories = useSetFilmCategories();

  const [categoryIds, setCategoryIds] = useState<string[]>(
    film?.categories.map((category) => category.id) ?? [],
  );
  const [posterUrl, setPosterUrl] = useState<string | null>(film?.poster_url ?? null);
  const [backdropUrl, setBackdropUrl] = useState<string | null>(film?.backdrop_url ?? null);
  const [slugTouched, setSlugTouched] = useState(editing);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [castText, setCastText] = useState((film?.cast_members ?? []).join(", "));

  const titleId = useId();
  const slugId = useId();
  const synopsisId = useId();
  const runtimeId = useId();
  const yearId = useId();
  const directorId = useId();
  const castId = useId();
  const languageId = useId();
  const accessId = useId();
  const seriesTitleId = useId();
  const seriesSlugId = useId();
  const episodeNumberId = useId();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FilmInput>({
    resolver: zodResolver(filmInputSchema),
    defaultValues: film === undefined ? blank(videoProvider) : toFormValues(film),
  });

  const title = watch("title");
  const slug = watch("slug");
  const posterPath = watch("poster_path") ?? null;
  const backdropPath = watch("backdrop_path") ?? null;

  // The slug follows the title until someone edits it, and then it is theirs. Recomputing it
  // afterwards would silently undo a deliberate choice, and the slug is the film's public URL.
  useEffect(() => {
    if (slugTouched) return;
    setValue("slug", slugify(title), { shouldValidate: title !== "" });
  }, [title, slugTouched, setValue]);

  const slugQuery = useSlugAvailable(slug, film?.id);
  const slugTaken = slug !== "" && slugQuery.data === false;
  // One source of truth for both the rendered message and `aria-describedby`, so they cannot
  // disagree about which of the two slug states is in effect.
  const slugError =
    localizeValidationMessage(errors.slug?.message) ??
    (slugTaken ? "Энэ URL хаяг аль хэдийн ашиглагдсан байна." : undefined);

  const video: VideoValue = {
    assetId: watch("video_asset_id") ?? null,
    playbackId: watch("playback_id") ?? null,
    status: watch("video_status") ?? "processing",
  };

  const busy = isSubmitting || createFilm.isPending || updateFilm.isPending;

  const save = (status: FilmStatus) =>
    handleSubmit(async (values) => {
      if (slugTaken) {
        toast.error("Энэ URL хаяг аль хэдийн ашиглагдсан байна.");
        return;
      }

      const payload: FilmInput = { ...values, status, cast_members: parseCast(castText) };

      try {
        const saved = editing
          ? await updateFilm.mutateAsync({ id: film.id, patch: payload })
          : await createFilm.mutateAsync(payload);

        await setCategories.mutateAsync({
          filmId: saved.id,
          assignments: toAssignments(categoryIds),
        });

        toast.success(
          status === "published"
            ? `${saved.title} нийтлэгдлээ.`
            : `${saved.title} ноорог хэлбэрээр хадгалагдлаа.`,
        );

        // A created film lands on its own edit page: the next thing an admin does after creating
        // one is almost always attach art to it, and the table would cost them a click to return.
        if (editing) router.refresh();
        else router.push(routes.adminFilmEdit(saved.id));
      } catch (cause) {
        toast.error(describeError(cause, "Хадгалж чадсангүй.", "mn"));
      }
    });

  const remove = async () => {
    if (!editing) return;
    try {
      await deleteFilm.mutateAsync(film.id);
      toast.success(`${film.title} устгагдлаа.`);
      router.push(routes.adminFilms());
    } catch (cause) {
      toast.error(describeError(cause, "Устгаж чадсангүй.", "mn"));
      setConfirmingDelete(false);
    }
  };

  return (
    <form className="space-y-7" onSubmit={save(editing ? film.status : "draft")}>
      <div className="space-y-7">
        <section className="rounded-2xl border border-white/[0.07] bg-surface/45 p-5 sm:p-7">
          <header className="mb-6">
            <h2 className="font-display text-section font-semibold text-ink">Үндсэн мэдээлэл</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Үзэгч киноны хуудсанд харах гол мэдээллээ оруулна.
            </p>
          </header>
          <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
            <Field
              id={titleId}
              label="Нэр"
              required
              error={localizeValidationMessage(errors.title?.message)}
            >
              <TextInput
                id={titleId}
                aria-invalid={errors.title !== undefined}
                aria-describedby={describedBy(titleId, errors.title?.message)}
                {...register("title")}
              />
            </Field>

            <Field
              id={slugId}
              label="URL хаяг"
              required
              error={slugError}
              hint={slug === "" ? "Нэрнээс автоматаар үүснэ." : `/film/${slug}`}
            >
              <TextInput
                id={slugId}
                aria-invalid={errors.slug !== undefined || slugTaken}
                // Must be `slugError`, not `errors.slug?.message`. The two are different states: a
                // validation failure sets `errors.slug`, while a duplicate slug only sets `slugTaken`,
                // which `Field` renders from its own `error` prop. Pointing `aria-describedby` at the
                // narrower one made the input `aria-invalid` with a description pointing at the hint —
                // and `Field` omits the hint while an error is showing, so the id referenced an element
                // that was not in the DOM. Screen readers announce nothing.
                aria-describedby={describedBy(slugId, slugError, slug)}
                {...register("slug", {
                  onChange: () => {
                    setSlugTouched(true);
                  },
                })}
              />
            </Field>

            <Field
              id={synopsisId}
              label="Товч агуулга"
              error={localizeValidationMessage(errors.synopsis?.message)}
              className="lg:col-span-2"
            >
              <TextArea
                id={synopsisId}
                rows={4}
                aria-invalid={errors.synopsis !== undefined}
                {...register("synopsis", { setValueAs: emptyToNull })}
              />
            </Field>

            <Field
              id={directorId}
              label="Найруулагч"
              error={localizeValidationMessage(errors.director?.message)}
            >
              <TextInput id={directorId} {...register("director", { setValueAs: emptyToNull })} />
            </Field>

            <Field id={castId} label="Дүрүүдэд тоглосон" hint="Нэрсийг таслалаар тусгаарлана.">
              <TextInput
                id={castId}
                value={castText}
                aria-describedby={describedBy(castId, undefined, true)}
                onChange={(event) => {
                  setCastText(event.target.value);
                }}
              />
            </Field>

            <Field
              id={runtimeId}
              label="Үргэлжлэх хугацаа (минут)"
              error={localizeValidationMessage(errors.runtime_seconds?.message)}
            >
              <TextInput
                id={runtimeId}
                type="number"
                min={1}
                inputMode="numeric"
                defaultValue={secondsToMinutes(film?.runtime_seconds ?? null)}
                {...register("runtime_seconds", { setValueAs: minutesToSeconds })}
              />
            </Field>

            <Field
              id={yearId}
              label="Гарсан он"
              error={localizeValidationMessage(errors.release_year?.message)}
            >
              <TextInput
                id={yearId}
                type="number"
                min={1888}
                max={2100}
                inputMode="numeric"
                {...register("release_year", { setValueAs: emptyToNullNumber })}
              />
            </Field>

            <Field
              id={languageId}
              label="Киноны хэл"
              error={localizeValidationMessage(errors.language?.message)}
              hint="Киноны ярианы хэл."
            >
              <TextInput id={languageId} {...register("language", { setValueAs: emptyToNull })} />
            </Field>
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-surface/45 p-5 sm:p-7">
          <h2 className="font-display text-section font-semibold text-ink">Цувралын мэдээлэл</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Энэ киног цувралд оруулахын тулд гурван талбарыг бүгдийг бөглөнө үү. Дан кино бол хоосон
            үлдээнэ.
          </p>
          <div className="mt-5 grid gap-6 lg:grid-cols-3">
            <Field
              id={seriesTitleId}
              label="Цувралын нэр"
              error={localizeValidationMessage(errors.series_title?.message)}
            >
              <TextInput
                id={seriesTitleId}
                placeholder="Жишээ: Хувь тавилангийн учрал"
                {...register("series_title", { setValueAs: emptyToNull })}
              />
            </Field>
            <Field
              id={seriesSlugId}
              label="Цувралын URL хаяг"
              hint="Бүх анги ижил URL хаягтай байна."
            >
              <TextInput
                id={seriesSlugId}
                placeholder="huvi-tavilan"
                {...register("series_slug", { setValueAs: emptyToNull })}
              />
            </Field>
            <Field id={episodeNumberId} label="Ангийн дугаар">
              <TextInput
                id={episodeNumberId}
                type="number"
                min={1}
                inputMode="numeric"
                placeholder="1"
                {...register("episode_number", { setValueAs: emptyToNullNumber })}
              />
            </Field>
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-surface/45 p-5 sm:p-7">
          <header className="mb-6">
            <h2 className="font-display text-section font-semibold text-ink">Нийтлэл ба ангилал</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Кино хаана харагдах, ямар нөхцөлөөр үзэхийг тохируулна.
            </p>
          </header>
          <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
            <Field
              id={accessId}
              label="Хандалтын эрх"
              error={localizeValidationMessage(errors.access_level?.message)}
            >
              <Select id={accessId} {...register("access_level")}>
                {accessLevelSchema.options.map((level) => (
                  <option key={level} value={level}>
                    {level === "free" ? "Үнэгүй" : level === "members" ? "Гишүүдэд" : "Төлбөртэй"}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="lg:col-span-2">
              <CategoryMultiSelect
                categories={categories}
                value={categoryIds}
                onChange={setCategoryIds}
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-ink-muted lg:col-span-2">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                {...register("is_featured")}
              />
              Энэ киног нүүр хуудсанд онцлох
            </label>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-white/[0.07] bg-surface/45 p-5 sm:p-7">
        <header className="mb-6">
          <h2 className="font-display text-section font-semibold text-ink">Постер ба видео</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Постер, арын зураг, видео эх үүсвэрээ нэмнэ үү.
          </p>
        </header>
        <div className="grid gap-8 lg:grid-cols-2">
          <ImageUploadField
            label="Постер"
            bucket="posters"
            kind="films"
            slug={slug}
            value={posterPath}
            previewUrl={posterUrl}
            blurb="JPEG, PNG, WebP эсвэл AVIF. 5 MB хүртэл. Босоо, ойролцоогоор 2:3 хэмжээтэй."
            onChange={(path, url) => {
              setValue("poster_path", path, { shouldDirty: true });
              setPosterUrl(url);
            }}
          />

          <ImageUploadField
            label="Арын зураг"
            bucket="backdrops"
            kind="films"
            slug={slug}
            value={backdropPath}
            previewUrl={backdropUrl}
            blurb="JPEG, PNG, WebP эсвэл AVIF. 5 MB хүртэл. Хэвтээ, ойролцоогоор 16:9 хэмжээтэй."
            onChange={(path, url) => {
              setValue("backdrop_path", path, { shouldDirty: true });
              setBackdropUrl(url);
            }}
          />

          <div className="lg:col-span-2">
            <VideoUploadField
              slug={slug}
              value={video}
              provider={videoProvider}
              onChange={(next) => {
                setValue("video_asset_id", next.assetId, { shouldDirty: true });
                setValue("playback_id", next.playbackId, { shouldDirty: true });
                setValue("video_status", next.status, { shouldDirty: true });
                // The provider is recorded per film, so a catalogue can hold films uploaded through
                // different providers at once. It changes only when a video is actually attached —
                // touching a draft's provider on its own would rewrite a row that was never touched.
                if (next.assetId !== null && next.provider !== undefined) {
                  setValue("video_provider", next.provider, { shouldDirty: true });
                }
              }}
            />
          </div>
        </div>
      </section>

      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center gap-3 border-t border-border bg-ground/95 px-4 py-3 backdrop-blur-xl sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 sm:pt-2">
        <Button type="button" variant="surface" size="md" disabled={busy} onClick={save("draft")}>
          Ноорог болгон хадгалах
        </Button>
        <Button
          type="button"
          variant="accent"
          size="md"
          disabled={busy}
          onClick={save("published")}
        >
          {editing && film.status === "published" ? "Хадгалаад нийтэлсэн хэвээр үлдээх" : "Нийтлэх"}
        </Button>

        {editing ? (
          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={busy}
            className="ml-auto text-danger hover:bg-danger/10 hover:text-danger"
            onClick={() => {
              setConfirmingDelete(true);
            }}
          >
            Устгах
          </Button>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        title="Энэ киног устгах уу?"
        body="Кино, ангиллын холбоос болон үзсэн явц устна. Байршуулсан зураг хадгалагдана. Энэ үйлдлийг буцаах боломжгүй."
        confirmLabel="Устгах"
        busy={deleteFilm.isPending}
        onConfirm={() => {
          void remove();
        }}
        onCancel={() => {
          setConfirmingDelete(false);
        }}
      />
    </form>
  );
}

/** A new film starts as a free, unlisted draft — publishing is always a deliberate second act. */
function blank(videoProvider: FilmInput["video_provider"]): FilmInput {
  return {
    title: "",
    slug: "",
    synopsis: null,
    runtime_seconds: null,
    release_year: null,
    director: null,
    cast_members: [],
    language: null,
    series_title: null,
    series_slug: null,
    episode_number: null,
    poster_path: null,
    backdrop_path: null,
    video_provider: videoProvider,
    video_asset_id: null,
    playback_id: null,
    trailer_asset_id: null,
    trailer_playback_id: null,
    video_status: "processing",
    status: "draft",
    access_level: "free",
    is_featured: false,
  };
}

function toFormValues(film: FilmDetail): FilmInput {
  return {
    title: film.title,
    slug: film.slug,
    synopsis: film.synopsis,
    runtime_seconds: film.runtime_seconds,
    release_year: film.release_year,
    director: film.director,
    cast_members: film.cast_members,
    language: film.language,
    series_title: film.series_title,
    series_slug: film.series_slug,
    episode_number: film.episode_number,
    poster_path: film.poster_path,
    backdrop_path: film.backdrop_path,
    video_provider: film.video_provider,
    video_asset_id: film.video_asset_id,
    playback_id: film.playback_id,
    trailer_asset_id: film.trailer_asset_id,
    trailer_playback_id: film.trailer_playback_id,
    video_status: film.video_status,
    status: film.status,
    access_level: film.access_level,
    is_featured: film.is_featured,
  };
}

/** Positions are 1-based and follow the order the admin ticked the boxes in. */
function toAssignments(ids: readonly string[]): Array<{ categoryId: string; position: number }> {
  return ids.map((categoryId, index) => ({ categoryId, position: index + 1 }));
}

function parseCast(text: string): string[] {
  return text
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");
}

/** An empty text input means "no value", which is `null` in the schema — never `""`. */
function emptyToNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function emptyToNullNumber(value: unknown): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** The form asks for minutes because that is how runtimes are discussed; the row stores seconds. */
function minutesToSeconds(value: unknown): number | null {
  const minutes = emptyToNullNumber(value);
  return minutes === null ? null : Math.round(minutes * 60);
}

function secondsToMinutes(seconds: number | null): string {
  return seconds === null ? "" : String(Math.round(seconds / 60));
}
