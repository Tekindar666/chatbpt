import type { Metadata } from "next";
import { I18nProvider } from "@/lib/i18n/provider";
import { messages } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";
import { Nav } from "./nav";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = messages[await getLocale()];
  return { title: meta.title, description: meta.description };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body>
        <I18nProvider locale={locale}>
          <Nav />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
