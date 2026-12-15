import type { Metadata } from "next";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Нууцлалын бодлого",
  description: "8kino таны мэдээллийг хэрхэн ашиглаж, хамгаалдаг тухай.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <Container className="mx-auto max-w-3xl py-12 sm:py-20">
      <article className="space-y-8 text-sm leading-7 text-ink-muted">
        <header className="space-y-3">
          <p className="text-xs font-semibold tracking-[0.18em] text-accent uppercase">8kino</p>
          <h1 className="font-display text-4xl font-semibold text-ink">Нууцлалын бодлого</h1>
          <p>Сүүлд шинэчилсэн: 2026 оны 12 сарын 15</p>
        </header>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Ямар мэдээлэл цуглуулдаг вэ?</h2>
          <p>
            Бүртгэл үүсгэхэд таны имэйл, Google эсвэл Facebook нэвтрэлтээр дамжсан бүртгэлийн
            мэдээлэл, эсвэл утасны дугаарыг Supabase Auth боловсруулна. Утасны дугаараар үүссэн
            бүртгэл нь имэйл болон social нэвтрэлтийн бүртгэлээс тусдаа байна. Нэвтэрсэн үед дуртай
            кино, үзсэн явц болон үзэлтийн бүртгэлийг хадгалж, үйлчилгээг ажиллуулахад шаардлагатай
            техникийн мэдээлэл сервер болон агуулга түгээх үйлчилгээний логт бүртгэгдэж болно.
          </p>
          <p>
            Нэвтрэх session-ийг вэб дээр хамгаалалттай cookie, мобайл төхөөрөмж дээр төхөөрөмжийн
            хамгаалалттай хадгалалтад хадгална. Одоогоор 8kino зар сурталчилгааны tracking cookie
            эсвэл гуравдагч талын сурталчилгааны profile ашигладаггүй.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Яагаад, хаана боловсруулдаг вэ?</h2>
          <p>
            Мэдээллийг нэвтрэлт, киноны сан, дуртай жагсаалт, үзэлтийн явцыг ажиллуулах,
            үйлчилгээний алдаа болон зүй бус хэрэглээг оношлоход ашиглана. Вэбийг Vercel, бүртгэл ба
            мэдээллийн санг Supabase, видео дамжуулалтыг Bunny.net үйлчилгээ үзүүлдэг. Эдгээр
            үйлчилгээ таны хүсэлтийг өөрийн серверээр дамжуулан боловсруулах боломжтой.
          </p>
          <p>
            Кино үзэх нь нийтийн каталогоор нэвтрэлтгүй боломжтой. Хувийн тохиргоо, дуртай жагсаалт
            болон үзэлтийн явц нь таны бүртгэлтэй холбогдоно.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Хадгалалт ба таны хүсэлт</h2>
          <p>
            Мэдээллийг үйлчилгээ үзүүлэхэд шаардлагатай хугацаанд хадгална. Өөрийн мэдээллээ харах,
            засуулах эсвэл бүртгэлээ устгуулах хүсэлтийг{" "}
            <a className="text-accent underline" href="mailto:tugit8833@gmail.com">
              tugit8833@gmail.com
            </a>{" "}
            хаягаар илгээнэ үү. Бүртгэл устгах хүсэлтийг эзэмшигч баталгаажуулж боловсруулна; хууль,
            аюулгүй байдлын шаардлагаар хадгалах ёстой бүртгэл үүнд хамаарахгүй байж болно.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Хүүхэд ба бодлогын өөрчлөлт</h2>
          <p>
            Энэ үйлчилгээ хүүхдэд тусгайлан зориулагдаагүй. Бодлого өөрчлөгдвөл энэ хуудсанд
            шинэчилсэн огноо, тайлбарыг нийтэлнэ. Холбоо барих: Төгөлдөр,{" "}
            <a className="text-accent underline" href="mailto:tugit8833@gmail.com">
              tugit8833@gmail.com
            </a>
            .
          </p>
        </section>
      </article>
    </Container>
  );
}
