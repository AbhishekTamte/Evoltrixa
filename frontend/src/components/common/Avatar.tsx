
import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";

const asDataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();

    r.onload = () => done(String(r.result));
    r.onerror = () => fail(r.error);

    r.readAsDataURL(blob);
  });

/** Fetch the signed-in user's profile picture. */
export function usePicture() {
  return useQuery({
    queryKey: ["picture"],
    staleTime: Infinity,

    queryFn: async () => {
      const res = await api.get<Blob>(
        "/profile/picture",
        { responseType: "blob" }
      );

      return res.status === 204
        ? null
        : asDataUrl(res.data);
    },
  });
}

/** Reusable user avatar with a branded fallback. */
export function Avatar({
  name,
  className = "h-9 w-9",
}: {
  name: string;
  className?: string;
}) {
  const picture = usePicture().data;

  return picture ? (
    <img
      src={picture}
      alt=""
      className={`${className} shrink-0 rounded-full border border-line object-cover`}
    />
  ) : (
    <span
      aria-hidden
      className={`${className} brand-gradient grid shrink-0 place-items-center rounded-full font-medium text-white`}
    >
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}
