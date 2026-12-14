import type { Metadata } from "next";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Үйлчилгээний нөхцөл",
  description: "8kino үйлчилгээг ашиглах нөхцөл.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <Container className="mx-auto max-w-3xl py-12 sm:py-20">
      <article className="space-y-8 text-sm leading-7 text-ink-muted">
        <header className="space-y-3">
          <p className="text-xs font-semibold tracking-[0.18em] text-accent uppercase">8kino</p>
          <h1 className="font-display text-4xl font-semibold text-ink">Үйлчилгээний нөхцөл</h1>
          <p>Сүүлд шинэчилсэн: 2026 оны 12 сарын 14</p>
        </header>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Үйлчилгээг ашиглах</h2>
          <p>8kino нь богино хэмжээний кино үзэх, каталог хайх, бүртгэлээрээ дуртай кино болон үзэлтийн явцаа хадгалах үйлчилгээ юм. Бүртгэл үүсгэхдээ үнэн зөв мэдээлэл ашиглаж, нэвтрэх эрхээ хамгаална уу. Таны бүртгэлээр хийгдсэн үйлдлийг та хариуцна.</p>
          <p>Үйлчилгээг хууль зөрчих, бусдын эрхийг зөрчих, системд саад учруулах, зөвшөөрөлгүй нэвтрэх зорилгоор ашиглахгүй. Энэ нөхцөлийг ноцтой зөрчсөн бүртгэлийн хандалтыг түдгэлзүүлж болно.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Кино болон оюуны өмч</h2>
          <p>8kino-н нэр, интерфэйс болон үйлчилгээний программ хангамжийг холбогдох эрх эзэмшигчид эзэмшинэ. Каталогт байрлах кино, постер, трейлер болон бусад бүтээлийн эрхийг тухайн эрх эзэмшигчид хадгална. Та эдгээрийг үйлчилгээний үзэх боломжийн хүрээнд ашиглаж болох бөгөөд хуулбарлах, дахин түгээх, арилжааны зорилгоор ашиглах эрх үүсэхгүй.</p>
          <p>Эрхийн зөрчлийн талаар мэдэгдэл илгээхдээ бүтээлийн нэр, эрхийн нотолгоо болон холбоо барих мэдээллээ <a className="text-accent underline" href="mailto:tugit8833@gmail.com">tugit8833@gmail.com</a> хаягаар явуулна уу.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Үйлчилгээний хүртээмж ба нөхцөлийн өөрчлөлт</h2>
          <p>Засвар, сүлжээ болон гуравдагч талын үйлчилгээний шалтгаанаар зарим боломж түр тасалдаж болно. Үйлчилгээ болон нөхцөлийг шинэчилж болох бөгөөд шинэчилсэн нөхцөл энэ хуудсанд нийтлэгдсэн өдрөөс хүчинтэй.</p>
        </section>

        <p>Үйлчилгээний эзэмшигч: Төгөлдөр · <a className="text-accent underline" href="mailto:tugit8833@gmail.com">tugit8833@gmail.com</a></p>
      </article>
    </Container>
  );
}
