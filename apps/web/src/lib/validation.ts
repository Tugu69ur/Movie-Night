const SERIES_GROUP_ERROR =
  "Series name, series slug and episode number must be filled in together.";

/** Rewords shared Zod messages for the Mongolian web forms without changing mobile copy. */
export function localizeValidationMessage(message: string | undefined): string | undefined {
  if (message === undefined) return undefined;
  if (message === SERIES_GROUP_ERROR) {
    return "Цувралын нэр, URL хаяг болон ангийн дугаарыг бүгдийг нь бөглөнө үү.";
  }
  if (message === "must be lowercase words separated by single hyphens") {
    return "Жижиг латин үсэг, тоо болон ганц зураас ашиглана уу.";
  }
  if (message === "Check the fields above.") return "Дээрх талбаруудыг шалгана уу.";

  const tooSmall = /^Too small: expected (string|number|array) to (?:have >=(\d+) characters|be >=(\d+))/.exec(
    message,
  );
  if (tooSmall !== null) {
    const minimum = tooSmall[2] ?? tooSmall[3] ?? "";
    if (tooSmall[1] === "string") return `Дор хаяж ${minimum} тэмдэгт оруулна уу.`;
    if (tooSmall[1] === "array") return `Дор хаяж ${minimum} утга оруулна уу.`;
    return `Утга ${minimum}-ээс багагүй байна.`;
  }

  const tooBig = /^Too big: expected (string|number|array) to (?:have <=(\d+) characters|be <=(\d+))/.exec(
    message,
  );
  if (tooBig !== null) {
    const maximum = tooBig[2] ?? tooBig[3] ?? "";
    if (tooBig[1] === "string") return `${maximum} тэмдэгтээс уртгүй байна.`;
    if (tooBig[1] === "array") return `${maximum}-аас олон утга оруулах боломжгүй.`;
    return `Утга ${maximum}-аас ихгүй байна.`;
  }

  return "Оруулсан мэдээллээ шалгана уу.";
}
