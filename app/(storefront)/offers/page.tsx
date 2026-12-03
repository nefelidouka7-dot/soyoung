import CategoryListingPage, {
  listingMetadata,
} from "@/features/products/components/product-listing";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateMetadata({ searchParams }: Props) {
  return listingMetadata({
    basePath: "/offers",
    searchParams,
    fallbackTitle: "Προσφορές σε κορεάτικα καλλυντικά",
    fallbackDescription:
      "Προσφορές και εκπτώσεις σε κορεάτικα καλλυντικά (K-beauty): περιποίηση προσώπου, μακιγιάζ και μαλλιά. Αποστολή σε όλη την Ελλάδα σε 2–5 εργάσιμες.",
  });
}

export default async function Page({ searchParams }: Props) {
  const sp = await searchParams;
  return (
    <CategoryListingPage
      params={Promise.resolve({ category: undefined })}
      searchParams={Promise.resolve({ ...sp, offers: "1" })}
    />
  );
}
