package com.itic.paris.platform.company.service;

import com.itic.paris.platform.auth.model.Advisor;
import com.itic.paris.platform.auth.model.Role;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import com.itic.paris.platform.auth.repository.UserRepository;
import com.itic.paris.platform.company.model.CompanySpaceCompany;
import com.itic.paris.platform.company.model.CompanySpaceOffer;
import com.itic.paris.platform.company.model.CompanySpaceSettings;
import com.itic.paris.platform.company.repository.CompanySpaceOfferRepository;
import com.itic.paris.platform.company.repository.CompanySpaceOfferValidatorRepository;
import com.itic.paris.platform.shared.notification.NotificationEmailService;
import com.itic.paris.platform.shared.ratelimit.FixedWindowRateLimiter;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Lot 15.3 : règles unitaires des offres d'entreprises (taille du message, plafond des alertes). Données fictives. */
class CompanyOfferRulesTest {

    private static CompanySpaceOffer offer(String description) {
        CompanySpaceCompany company = new CompanySpaceCompany();
        company.setCompanyName("Société Générale d'Électricité Fictive");
        company.setEmail("rh@electricite-fictive.test");
        CompanySpaceOffer o = new CompanySpaceOffer();
        o.setId(UUID.randomUUID());
        o.setCompany(company);
        o.setTitle("Chargé(e) de développement « RH » – alternance");
        o.setLocation("Évry-Courcouronnes");
        o.setStartDate(LocalDate.of(2027, 9, 1));
        o.setDescription(description);
        return o;
    }

    @Test
    @DisplayName("Message du candidat : tient dans 3 900 octets UTF-8 même avec une description de 3 000 caractères accentués et des emojis, sans couper un caractère")
    void studentMessageFitsInBytes() {
        String description = "Équipe ’RH’ • recrutement 😀 é ".repeat(100);
        String message = CompanyOfferService.studentMessage(offer(description), "https://cre.itic.test/student/offres?offre=x");
        int bytes = message.getBytes(StandardCharsets.UTF_8).length;
        assertThat(bytes).isLessThanOrEqualTo(CompanyOfferService.MESSAGE_MAX_BYTES);
        assertThat(message).endsWith("Voir l'offre et postuler : https://cre.itic.test/student/offres?offre=x").contains("…");
        // Aucune moitié d'emoji : la chaîne repasse à l'identique par l'UTF-8.
        assertThat(new String(message.getBytes(StandardCharsets.UTF_8), StandardCharsets.UTF_8)).isEqualTo(message);
        // Description courte : rien n'est coupé.
        assertThat(CompanyOfferService.studentMessage(offer("Missions de paie."), "u")).contains("Missions de paie.").doesNotContain("…");
    }

    @Test
    @DisplayName("Découpe UTF-8 : jamais au milieu d'un caractère")
    void fitUtf8NeverSplitsACharacter() {
        assertThat(CompanyOfferService.fitUtf8("aé😀b", 1)).isEqualTo("a");
        assertThat(CompanyOfferService.fitUtf8("aé😀b", 2)).isEqualTo("a");
        assertThat(CompanyOfferService.fitUtf8("aé😀b", 3)).isEqualTo("aé");
        assertThat(CompanyOfferService.fitUtf8("aé😀b", 6)).isEqualTo("aé");
        assertThat(CompanyOfferService.fitUtf8("aé😀b", 7)).isEqualTo("aé😀");
    }

    @Test
    @DisplayName("Alertes : au-delà du plafond du jour, plus aucun e-mail (la pastille reste) ; en dessous, un e-mail par valideur")
    void alertsStopAboveTheDailyCap() {
        CompanySpaceSettingsService settings = mock(CompanySpaceSettingsService.class);
        when(settings.getOrCreate()).thenReturn(new CompanySpaceSettings());
        UserRepository users = mock(UserRepository.class);
        Advisor advisor = new Advisor();
        advisor.setId(UUID.randomUUID());
        advisor.setEmail("conseiller@itic.test");
        advisor.setFirstName("Nadia");
        advisor.setActive(true);
        Role role = new Role();
        role.setName(RoleEnum.ADVISOR);
        advisor.setRole(role);
        when(users.findActiveStaff()).thenReturn(List.of(advisor));
        CompanySpaceOfferValidatorRepository named = mock(CompanySpaceOfferValidatorRepository.class);
        NotificationEmailService mail = mock(NotificationEmailService.class);
        FixedWindowRateLimiter limiter = mock(FixedWindowRateLimiter.class);
        CompanyOfferValidators validators = new CompanyOfferValidators(settings, users, named, mock(CompanySpaceOfferRepository.class),
                mail, limiter);
        ReflectionTestUtils.setField(validators, "frontendUrl", "https://cre.itic.test");
        ReflectionTestUtils.setField(validators, "alertsPerDay", 100);

        when(limiter.tryAcquire(eq("company-space-offer-alert:global"), anyInt(), any())).thenReturn(false);
        validators.alert(offer(null));
        verify(mail, never()).sendCompanySpaceOfferMail(anyString(), anyString(), any());

        when(limiter.tryAcquire(eq("company-space-offer-alert:global"), anyInt(), any())).thenReturn(true);
        validators.alert(offer(null));
        verify(mail).sendCompanySpaceOfferMail(eq("conseiller@itic.test"), anyString(), any());
    }
}
