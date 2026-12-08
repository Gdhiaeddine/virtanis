"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { getTranslations, Locale } from "../data/translations";
import styles from "./HostingFAQ.module.css";

interface HostingFAQProps {
  locale?: Locale;
}

export default function HostingFAQ({ locale = "en" }: HostingFAQProps) {
  const t = getTranslations(locale).hostingFaq;
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className={styles.section} id="faq">
      <div className={styles.container}>
        <div className={styles.header}>
          <span className={styles.sectionLabel}>{t.sectionLabel}</span>
          <h2 className={styles.title}>{t.title}</h2>
          <p className={styles.description}>{t.description}</p>
        </div>

        <div className={styles.list}>
          {t.items.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.question}
                className={`${styles.item} ${isOpen ? styles.itemOpen : ""}`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className={styles.trigger}
                >
                  <span>{item.question}</span>
                  <ChevronDown size={18} className={styles.icon} />
                </button>
                <div
                  className={`${styles.answerWrap} ${isOpen ? styles.answerOpen : ""}`}
                  aria-hidden={!isOpen}
                >
                  <div className={styles.answerInner}>
                    <p>{item.answer}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
