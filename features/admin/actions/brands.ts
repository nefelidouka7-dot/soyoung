"use server";

import { revalidatePath, updateTag } from "next/cache";
import { STOREFRONT_TAG } from "@/lib/storefront-cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/db/prisma";
import { sanitizeExternalHttpsUrl, sanitizePublicHref } from "@/lib/safe-href";
import { requireAdmin } from "@/lib/admin";
import { logActivity } from "@/lib/admin-activity";
import { slugify } from "@/lib/utils";

const brandSchema = z.object({
  name: z.string().min(1),
  slug: z.string().optional(),
  description: z.string().optional(),
  logo: z.string().optional(),
  banner: z.string().optional(),
  website: z.string().optional(),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
  featured: z.coerce.boolean().optional(),
  active: z.coerce.boolean().optional(),
});

/** Rejects unsafe URLs; `undefined` means a field was invalid. */
function safeBrandUrls(data: z.infer<typeof brandSchema>) {
  const website = data.website?.trim() ? sanitizeExternalHttpsUrl(data.website) : null;
  const logo = data.logo?.trim() ? sanitizePublicHref(data.logo) : null;
  const banner = data.banner?.trim() ? sanitizePublicHref(data.banner) : null;
  if (
    (data.website?.trim() && !website) ||
    (data.logo?.trim() && !logo) ||
    (data.banner?.trim() && !banner)
  ) {
    return undefined;
  }
  return { website, logo, banner };
}

export type BrandActionState = {
  error?: string;
};

function parseBrand(formData: FormData) {
  return brandSchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug") || undefined,
    description: formData.get("description") || undefined,
    logo: formData.get("logo") || undefined,
    banner: formData.get("banner") || undefined,
    website: formData.get("website") || undefined,
    seoTitle: formData.get("seoTitle") || undefined,
    seoDescription: formData.get("seoDescription") || undefined,
    featured: formData.get("featured") === "on" || formData.get("featured") === "true",
    active: formData.getAll("active").map(String).includes("true"),
  });
}

function toBrandData(
  data: z.infer<typeof brandSchema>,
  urls: NonNullable<ReturnType<typeof safeBrandUrls>>
) {
  return {
    name: data.name.trim(),
    slug: data.slug?.trim() ? slugify(data.slug) : slugify(data.name),
    description: data.description?.trim() || null,
    logo: urls.logo,
    banner: urls.banner,
    website: urls.website,
    seoTitle: data.seoTitle?.trim() || null,
    seoDescription: data.seoDescription?.trim() || null,
    featured: Boolean(data.featured),
    active: data.active !== false,
  };
}

export async function createBrand(
  _prev: BrandActionState,
  formData: FormData
): Promise<BrandActionState> {
  const session = await requireAdmin();
  const parsed = parseBrand(formData);
  if (!parsed.success) return { error: "Έλεγξε τα πεδία του brand." };
  const urls = safeBrandUrls(parsed.data);
  if (!urls) return { error: "Μη έγκυρο URL (website: μόνο https://)." };

  try {
    const brand = await prisma.brand.create({ data: toBrandData(parsed.data, urls) });
    await logActivity(session, {
      action: "create",
      entity: "brand",
      entityId: brand.id,
      label: brand.name,
      summary: "Δημιούργησε το brand",
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "Υπάρχει ήδη brand με αυτό το slug." };
    }
    throw e;
  }
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/brands");
  redirect("/admin/brands");
}

export async function updateBrand(
  id: string,
  _prev: BrandActionState,
  formData: FormData
): Promise<BrandActionState> {
  const session = await requireAdmin();
  const parsed = parseBrand(formData);
  if (!parsed.success) return { error: "Έλεγξε τα πεδία του brand." };
  const urls = safeBrandUrls(parsed.data);
  if (!urls) return { error: "Μη έγκυρο URL (website: μόνο https://)." };

  try {
    const brand = await prisma.brand.update({
      where: { id },
      data: toBrandData(parsed.data, urls),
    });
    await logActivity(session, {
      action: "update",
      entity: "brand",
      entityId: id,
      label: brand.name,
      summary: "Επεξεργάστηκε το brand",
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "Υπάρχει ήδη brand με αυτό το slug." };
    }
    throw e;
  }
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/brands");
  redirect("/admin/brands");
}

export async function deleteBrand(id: string) {
  const session = await requireAdmin();
  const count = await prisma.product.count({ where: { brandId: id } });
  if (count > 0) {
    throw new Error("Δεν γίνεται διαγραφή brand που έχει προϊόντα.");
  }
  const brand = await prisma.brand.delete({ where: { id } });
  await logActivity(session, {
    action: "delete",
    entity: "brand",
    entityId: id,
    label: brand.name,
    summary: "Διέγραψε το brand",
  });
  updateTag(STOREFRONT_TAG);
  revalidatePath("/admin/brands");
}
