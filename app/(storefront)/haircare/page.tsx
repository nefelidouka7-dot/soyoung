import CategoryListingPage, {
  listingMetadata,
} from "@/features/products/components/product-listing";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateMetadata({ searchParams }: Props) {
  return listingMetadata({ basePath: "/haircare", category: "haircare", searchParams });
}

export default async function Page({ searchParams }: Props) {
  return (
    <CategoryListingPage
      params={Promise.resolve({ category: "haircare" })}
      searchParams={searchParams}
    />
  );
}
