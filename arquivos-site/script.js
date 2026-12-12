(() => {
  const elements = document.querySelectorAll(".reveal");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reducedMotion || !("IntersectionObserver" in window)) {
    return;
  }

  document.documentElement.classList.add("js");

  const visibilityThreshold = 0.12;
  const resetThreshold = 0.02;

  /*
    Histerese para evitar piscadas quando a rolagem para perto do limite:
    - entra com 12% do elemento visível;
    - só reinicia quando restam 2% ou menos, ou quando sai totalmente da área.
    Entre 2% e 12%, mantém o estado anterior sem alternar a animação.
    Assim, a entrada continua recorrente ao voltar à seção, mas não pisca
    quando o scroll/inércia oscila poucos pixels junto à borda da viewport.
  */
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (
        entry.isIntersecting &&
        entry.intersectionRatio >= visibilityThreshold
      ) {
        entry.target.classList.add("is-visible");
      } else if (
        !entry.isIntersecting ||
        entry.intersectionRatio <= resetThreshold
      ) {
        entry.target.classList.remove("is-visible");
      }
      // Na faixa intermediária, não altera a classe: preserva o estado atual.
    });
  }, {
    threshold: [0, resetThreshold, visibilityThreshold],
    rootMargin: "0px 0px -7% 0px"
  });

  elements.forEach((element) => observer.observe(element));

  const accordionItems = Array.from(document.querySelectorAll(".fourth-fold__item"));

  accordionItems.forEach((item) => {
    const trigger = item.querySelector(".fourth-fold__trigger");
    const panel = item.querySelector(".fourth-fold__panel");

    if (!trigger || !panel) return;

    trigger.addEventListener("click", () => {
      const willOpen = trigger.getAttribute("aria-expanded") !== "true";

      accordionItems.forEach((otherItem) => {
        const otherTrigger = otherItem.querySelector(".fourth-fold__trigger");
        const otherPanel = otherItem.querySelector(".fourth-fold__panel");
        const isCurrent = otherItem === item;

        otherItem.classList.toggle("is-open", isCurrent && willOpen);
        otherTrigger.setAttribute("aria-expanded", String(isCurrent && willOpen));
        otherPanel.setAttribute("aria-hidden", String(!(isCurrent && willOpen)));
      });
    });
  });

  /*
    Rolagem inercial para mouse/trackpad em ponteiros finos.
    O wheel não avança em saltos: cada delta atualiza um destino e o scroll
    aproxima-se dele com easing contínuo via requestAnimationFrame.
    Touch e usuários com movimento reduzido permanecem no comportamento nativo.
  */
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

  if (finePointer && !motionPreference.matches) {
    document.documentElement.classList.add("smooth-wheel");

    let currentY = window.scrollY;
    let targetY = currentY;
    let animationFrame = null;
    let previousTime = 0;

    const maximumScroll = () =>
      Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const canScrollInsideTarget = (target, deltaY) => {
      let node = target instanceof Element ? target : null;

      while (node && node !== document.body && node !== document.documentElement) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        const hasScrollableContent =
          (overflowY === "auto" || overflowY === "scroll") &&
          node.scrollHeight > node.clientHeight + 1;

        if (hasScrollableContent) {
          const atTop = node.scrollTop <= 0;
          const atBottom =
            node.scrollTop + node.clientHeight >= node.scrollHeight - 1;

          if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
            return true;
          }
        }

        node = node.parentElement;
      }

      return false;
    };

    const stopInertia = () => {
      if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
      }
      currentY = window.scrollY;
      targetY = currentY;
      previousTime = 0;
    };

    const animateScroll = (time) => {
      if (!previousTime) previousTime = time;
      const elapsed = Math.min(40, time - previousTime);
      previousTime = time;

      // Time-based exponential easing: consistent across 60/120/144Hz screens.
      const easing = 1 - Math.exp(-elapsed / 155);
      const difference = targetY - currentY;

      currentY += difference * easing;

      if (Math.abs(difference) < 0.45) {
        currentY = targetY;
        window.scrollTo(0, currentY);
        animationFrame = null;
        previousTime = 0;
        return;
      }

      window.scrollTo(0, currentY);
      animationFrame = requestAnimationFrame(animateScroll);
    };

    window.addEventListener("wheel", (event) => {
      if (
        event.defaultPrevented ||
        !event.cancelable ||
        event.ctrlKey ||
        event.metaKey ||
        event.deltaY === 0 ||
        canScrollInsideTarget(event.target, event.deltaY)
      ) {
        return;
      }

      let delta = event.deltaY;
      if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
        delta *= 16;
      } else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
        delta *= window.innerHeight;
      }

      event.preventDefault();

      if (animationFrame === null) {
        currentY = window.scrollY;
        targetY = currentY;
      }

      targetY = Math.max(
        0,
        Math.min(maximumScroll(), targetY + delta)
      );

      if (animationFrame === null && Math.abs(targetY - currentY) > 0.45) {
        animationFrame = requestAnimationFrame(animateScroll);
      }
    }, { passive: false });

    // Hand control back cleanly to native keyboard, touch, and scrollbar input.
    const syncToNativePosition = () => {
      stopInertia();
      requestAnimationFrame(() => {
        currentY = window.scrollY;
        targetY = currentY;
      });
    };

    window.addEventListener("touchstart", syncToNativePosition, { passive: true });
    window.addEventListener("keydown", (event) => {
      if ([
        "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "
      ].includes(event.key)) {
        syncToNativePosition();
      }
    });

    window.addEventListener("scroll", () => {
      if (animationFrame === null) {
        currentY = window.scrollY;
        targetY = currentY;
      }
    }, { passive: true });

    window.addEventListener("resize", () => {
      targetY = Math.min(targetY, maximumScroll());
      currentY = Math.min(currentY, maximumScroll());
    }, { passive: true });

    motionPreference.addEventListener?.("change", (event) => {
      if (event.matches) {
        document.documentElement.classList.remove("smooth-wheel");
        stopInertia();
      } else {
        document.documentElement.classList.add("smooth-wheel");
      }
    });
  }


  // Carrossel circular manual: três cartões visíveis, sempre um em cada posição.
  const carousel = document.querySelector(".fifth-fold__carousel-shell");

  if (carousel) {
    const viewport = carousel.querySelector(".fifth-fold__viewport");
    const track = carousel.querySelector(".fifth-fold__track");
    const previousButton = carousel.querySelector(".fifth-fold__arrow--prev");
    const nextButton = carousel.querySelector(".fifth-fold__arrow--next");
    const liveRegion = document.querySelector(".fifth-fold__live");
    const originalCards = Array.from(track.children).filter((card) =>
      card.matches("[data-card='true']")
    );
    const total = originalCards.length;
    const cloneCount = 2;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (total === 5) {
      // Cópias de apoio só nas extremidades: permitem atravessar o quinto e o primeiro sem salto visual.
      const beforeFragment = document.createDocumentFragment();
      originalCards.slice(-cloneCount).forEach((card) => {
        const clone = card.cloneNode(true);
        clone.dataset.clone = "true";
        beforeFragment.appendChild(clone);
      });

      const afterFragment = document.createDocumentFragment();
      originalCards.slice(0, cloneCount).forEach((card) => {
        const clone = card.cloneNode(true);
        clone.dataset.clone = "true";
        afterFragment.appendChild(clone);
      });

      track.insertBefore(beforeFragment, track.firstChild);
      track.appendChild(afterFragment);

      const slides = Array.from(track.querySelectorAll("[data-card='true']"));
      // Índice 2 é o primeiro cartão original; índice 1 e 3 são os seus vizinhos.
      let currentIndex = cloneCount;
      let isTransitioning = false;

      const updateCardStates = () => {
        slides.forEach((card, index) => {
          const active = index === currentIndex;
          const side = index === currentIndex - 1 || index === currentIndex + 1;

          card.classList.toggle("is-active", active);
          card.classList.toggle("is-side", side);
          card.setAttribute("aria-hidden", active || side ? "false" : "true");

          if (active) {
            const title = card.querySelector("h3")?.textContent?.trim() || "";
            card.setAttribute("aria-label", `${title}. Em destaque.`);
          } else {
            card.removeAttribute("aria-label");
          }
        });

        const activeTitle = slides[currentIndex]?.querySelector("h3")?.textContent?.trim();
        if (liveRegion && activeTitle) liveRegion.textContent = activeTitle;
      };

      const setPosition = (animate = true) => {
        const activeCard = slides[currentIndex];
        if (!activeCard) return;

        // Centraliza o cartão ativo pelo centro geométrico real do elemento.
        const cardCenter = activeCard.offsetLeft + activeCard.offsetWidth / 2;
        const viewportCenter = viewport.clientWidth / 2;
        const offset = viewportCenter - cardCenter;

        if (!animate || reducedMotion) {
          track.style.transition = "none";
          track.style.transform = `translate3d(${offset}px, 0, 0)`;
          void track.offsetWidth;
          track.style.transition = "";
        } else {
          track.style.transform = `translate3d(${offset}px, 0, 0)`;
        }
      };

      const update = (animate = true) => {
        updateCardStates();
        setPosition(animate);
      };

      const normalizeAfterLoop = () => {
        /*
          O cartão clonado já atravessou a janela na mesma direção.
          Reposicionamos no original visualmente idêntico sem animação.
          Também suspendemos por um instante as transições dos cartões e
          de seus elementos internos para impedir uma piscada na troca
          entre o clone e o cartão original.
        */
        const isForwardLoop = currentIndex === cloneCount + total;
        const isBackwardLoop = currentIndex === cloneCount - 1;

        if (!isForwardLoop && !isBackwardLoop) return;

        const transitionElements = slides.flatMap((card) => [
          card,
          ...card.querySelectorAll("*")
        ]);
        const previousTransitions = transitionElements.map(
          (element) => element.style.transition
        );

        transitionElements.forEach((element) => {
          element.style.transition = "none";
        });

        // Confirma a suspensão antes de trocar os estados ativo/lateral.
        void track.offsetWidth;

        currentIndex = isForwardLoop
          ? cloneCount
          : cloneCount + total - 1;

        update(false);

        // Aplica a posição e os estados finais antes de restaurar as transições.
        void track.offsetWidth;

        transitionElements.forEach((element, index) => {
          element.style.transition = previousTransitions[index];
        });
      };

      // Pausa de leitura entre as mudanças automáticas.
      const autoplayDelay = 3000;
      const transitionFallbackDelay = 1400;
      let autoplayTimer = null;
      let transitionFallbackTimer = null;
      let carouselIsVisible = false;
      let carouselPaused = false;

      const clearAutoplay = () => {
        if (autoplayTimer !== null) {
          window.clearTimeout(autoplayTimer);
          autoplayTimer = null;
        }
      };

      const clearTransitionFallback = () => {
        if (transitionFallbackTimer !== null) {
          window.clearTimeout(transitionFallbackTimer);
          transitionFallbackTimer = null;
        }
      };

      const scheduleAutoplay = () => {
        clearAutoplay();

        if (
          reducedMotion ||
          !carouselIsVisible ||
          carouselPaused ||
          document.hidden ||
          isTransitioning
        ) return;

        autoplayTimer = window.setTimeout(() => {
          autoplayTimer = null;
          move(1);
        }, autoplayDelay);
      };

      const finishTransition = () => {
        if (!isTransitioning) return;

        clearTransitionFallback();
        normalizeAfterLoop();
        isTransitioning = false;
        scheduleAutoplay();
      };

      const move = (direction) => {
        if (isTransitioning || (direction !== 1 && direction !== -1)) return;

        clearAutoplay();
        clearTransitionFallback();
        isTransitioning = true;
        currentIndex += direction;
        update(true);

        if (reducedMotion) {
          normalizeAfterLoop();
          isTransitioning = false;
          scheduleAutoplay();
          return;
        }

        // Libera o carrossel mesmo se o navegador não emitir transitionend.
        transitionFallbackTimer = window.setTimeout(
          finishTransition,
          transitionFallbackDelay
        );
      };

      track.addEventListener("transitionend", (event) => {
        if (
          event.target !== track ||
          event.propertyName !== "transform" ||
          !isTransitioning
        ) return;

        finishTransition();
      });

      track.addEventListener("transitioncancel", () => {
        finishTransition();
      });

      previousButton?.addEventListener("click", () => move(-1));
      nextButton?.addEventListener("click", () => move(1));

      carousel.addEventListener("keydown", (event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          move(-1);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          move(1);
        }
      });

      window.addEventListener("resize", () => {
        if (!isTransitioning) setPosition(false);
      }, { passive: true });

      // Pausa enquanto o cursor estiver sobre os cards ou controles; retoma ao sair.
      carousel.addEventListener("mouseenter", () => {
        carouselPaused = true;
        clearAutoplay();
      });

      carousel.addEventListener("mouseleave", () => {
        carouselPaused = false;
        scheduleAutoplay();
      });

      carousel.addEventListener("focusin", () => {
        carouselPaused = true;
        clearAutoplay();
      });

      carousel.addEventListener("focusout", (event) => {
        if (!carousel.contains(event.relatedTarget)) {
          carouselPaused = false;
          scheduleAutoplay();
        }
      });

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          clearAutoplay();
        } else {
          scheduleAutoplay();
        }
      });

      // Observe a viewport real dos cards (não o shell mais largo que os próprios cards).
      if ("IntersectionObserver" in window) {
        const carouselObserver = new IntersectionObserver((entries) => {
          const entry = entries[entries.length - 1];
          carouselIsVisible = Boolean(entry && entry.isIntersecting);
          if (carouselIsVisible) {
            scheduleAutoplay();
          } else {
            clearAutoplay();
          }
        }, { threshold: 0 });

        carouselObserver.observe(viewport);
      } else {
        carouselIsVisible = true;
      }

      // Garante o primeiro agendamento caso a viewport já esteja na tela ao carregar.
      const initialBounds = viewport.getBoundingClientRect();
      carouselIsVisible =
        initialBounds.bottom > 0 &&
        initialBounds.top < window.innerHeight &&
        initialBounds.right > 0 &&
        initialBounds.left < window.innerWidth;

      update(false);
      scheduleAutoplay();
    }
  }

  // Sexta dobra: um item aberto por vez; o ícone de mais transforma-se em X.
  const sixthItems = Array.from(document.querySelectorAll(".sixth-fold__item"));

  sixthItems.forEach((item) => {
    const trigger = item.querySelector(".sixth-fold__trigger");
    const panel = item.querySelector(".sixth-fold__panel");

    if (!trigger || !panel) return;

    trigger.addEventListener("click", () => {
      const shouldOpen = trigger.getAttribute("aria-expanded") !== "true";

      sixthItems.forEach((otherItem) => {
        const otherTrigger = otherItem.querySelector(".sixth-fold__trigger");
        const otherPanel = otherItem.querySelector(".sixth-fold__panel");
        const isCurrent = otherItem === item;
        const open = isCurrent && shouldOpen;

        otherItem.classList.toggle("is-open", open);
        otherTrigger.setAttribute("aria-expanded", String(open));
        otherPanel.setAttribute("aria-hidden", String(!open));
      });
    });
  });

})();
  // Décima dobra: perguntas frequentes, com um item aberto por vez.
  const faqItems = Array.from(document.querySelectorAll(".faq-fold__item"));

  faqItems.forEach((item) => {
    const trigger = item.querySelector(".faq-fold__trigger");
    const panel = item.querySelector(".faq-fold__panel");

    if (!trigger || !panel) return;

    trigger.addEventListener("click", () => {
      const shouldOpen = trigger.getAttribute("aria-expanded") !== "true";

      faqItems.forEach((otherItem) => {
        const otherTrigger = otherItem.querySelector(".faq-fold__trigger");
        const otherPanel = otherItem.querySelector(".faq-fold__panel");
        const isCurrent = otherItem === item;
        const open = isCurrent && shouldOpen;

        otherItem.classList.toggle("is-open", open);
        otherTrigger.setAttribute("aria-expanded", String(open));
        otherPanel.setAttribute("aria-hidden", String(!open));
      });
    });
  });



  // Dobra 8: o conteúdo desaparece em conjunto conforme a dobra 9 sobe.
  // O limite usa a posição da dobra 9 na viewport, não a posição individual
  // de cada texto. Assim, nenhum título ou parágrafo fica exposto acima do CTA.
  // O efeito é reversível ao rolar para cima e preserva o fundo da dobra 8.
  (() => {
    const paymentFold = document.querySelector(".payment-fold");
    const ctaFold = document.querySelector(".cta-fold");
    if (!paymentFold || !ctaFold) return;

    const fadeTargets = Array.from(
      paymentFold.querySelectorAll(
        ".payment-fold__title, .payment-fold__intro, .payment-fold__card"
      )
    );
    let coverFrame = null;

    const updatePaymentCover = () => {
      coverFrame = null;

      if (!window.matchMedia("(min-width: 1101px)").matches) {
        fadeTargets.forEach((element) => {
          element.style.removeProperty("--cta-element-opacity");
        });
        return;
      }

      const viewportHeight = Math.max(1, window.innerHeight);
      const ctaTop = ctaFold.getBoundingClientRect().top;
      const fadeEnd = 320;
      const fadeStart = Math.max(fadeEnd + 1, viewportHeight * 0.88);
      const opacity = Math.min(
        1,
        Math.max(0, (ctaTop - fadeEnd) / (fadeStart - fadeEnd))
      );

      fadeTargets.forEach((element) => {
        element.style.setProperty("--cta-element-opacity", opacity.toFixed(4));
      });
    };

    const schedulePaymentCoverUpdate = () => {
      if (coverFrame !== null) return;
      coverFrame = window.requestAnimationFrame(updatePaymentCover);
    };

    window.addEventListener("scroll", schedulePaymentCoverUpdate, { passive: true });
    window.addEventListener("resize", schedulePaymentCoverUpdate, { passive: true });
    updatePaymentCover();
  })();
(() => {
  const header = document.querySelector(".site-header");
  if (!header) return;

  const toggle = header.querySelector(".site-menu-toggle");
  const nav = header.querySelector(".site-nav");
  if (!toggle || !nav) return;

  const setMenuOpen = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    nav.classList.toggle("is-open", open);
  };

  toggle.addEventListener("click", () => {
    setMenuOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setMenuOpen(false));
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setMenuOpen(false);
  });

  const updateHeader = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 18);
    header.classList.toggle("is-hidden", window.scrollY > 40);
    if (window.innerWidth > 760) setMenuOpen(false);
  };

  window.addEventListener("scroll", updateHeader, { passive: true });
  window.addEventListener("resize", updateHeader, { passive: true });
  updateHeader();
})();
