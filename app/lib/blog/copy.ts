import type { BlogCategory, BlogLocale } from "./content";
const labels = {
  en: {
    title: "OpenCiVera Blog",
    eyebrow: "Ideas, product & engineering",
    description: "Notes on building OpenCiVera, professional identity and the way we create CVs.",
    featured: "Featured",
    all: "All articles",
    latest: "Latest articles",
    archive: "Article archive",
    browse: "View all articles",
    categories: {
      product: "Product",
      engineering: "Engineering",
      career: "Career",
      "behind-the-scenes": "Behind the scenes"
    },
    categoriesLabel: "Article categories",
    read: "Read article",
    related: "Related articles",
    back: "Back to blog",
    previous: "Previous",
    next: "Next",
    page: "Page",
    pagination: "Article pages",
    noPosts: "No articles in this category yet.",
    highlights: "Explore OpenCiVera",
    docs: "Read the documentation",
    sample: "Explore a sample LiveCV",
    changelog: "See what changed",
    follow: "Follow the blog",
    rssDescription: "Subscribe in your preferred RSS reader. No account or email address required.",
    rss: "Subscribe via RSS",
    share: "Share this article",
    linkedIn: "Share on LinkedIn",
    facebook: "Share on Facebook",
    contents: "In this article"
  },
  pl: {
    title: "Blog OpenCiVera",
    eyebrow: "Pomysły, produkt i inżynieria",
    description: "O rozwoju OpenCiVera, tożsamości zawodowej i sposobie tworzenia CV.",
    featured: "Wyróżniony artykuł",
    all: "Wszystkie artykuły",
    latest: "Najnowsze artykuły",
    archive: "Archiwum artykułów",
    browse: "Zobacz wszystkie artykuły",
    categories: {
      product: "Produkt",
      engineering: "Inżynieria",
      career: "Kariera",
      "behind-the-scenes": "Kulisy projektu"
    },
    categoriesLabel: "Kategorie artykułów",
    read: "Czytaj artykuł",
    related: "Powiązane artykuły",
    back: "Wróć do bloga",
    previous: "Poprzednia",
    next: "Następna",
    page: "Strona",
    pagination: "Strony artykułów",
    noPosts: "W tej kategorii nie ma jeszcze artykułów.",
    highlights: "Poznaj OpenCiVera",
    docs: "Przeczytaj dokumentację",
    sample: "Zobacz przykładowe LiveCV",
    changelog: "Zobacz historię zmian",
    follow: "Obserwuj blog",
    rssDescription: "Subskrybuj w swoim czytniku RSS. Bez konta i podawania adresu e-mail.",
    rss: "Subskrybuj przez RSS",
    share: "Udostępnij artykuł",
    linkedIn: "Udostępnij na LinkedIn",
    facebook: "Udostępnij na Facebooku",
    contents: "W tym artykule"
  }
} satisfies Record<
  BlogLocale,
  { categories: Record<BlogCategory, string> } & Record<string, unknown>
>;
export function blogCopy(locale: string) {
  return labels[locale === "pl" ? "pl" : "en"];
}
