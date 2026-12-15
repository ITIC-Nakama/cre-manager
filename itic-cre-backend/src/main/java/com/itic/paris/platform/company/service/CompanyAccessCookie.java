package com.itic.paris.platform.company.service;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;

/**
 * Lot 15.2 : le navigateur de l'entreprise garde son accès dans un cookie HttpOnly (illisible par le JavaScript de la
 * page), limité aux adresses de l'Espace entreprise. Comme les cookies de connexion : SameSite=Lax, Secure en production.
 */
@Component
public class CompanyAccessCookie {

    public static final String NAME = "cre_entreprise";

    @Value("${security.jwt.cookie.secure:false}")
    private boolean secure;

    public String read(HttpServletRequest request) {
        if (request.getCookies() == null) {
            return null;
        }
        return Arrays.stream(request.getCookies()).filter(c -> NAME.equals(c.getName())).map(Cookie::getValue)
                .filter(v -> v != null && !v.isBlank()).findFirst().orElse(null);
    }

    public void set(HttpServletRequest request, HttpServletResponse response, String token, Instant expiresAt) {
        long seconds = Math.max(0, Duration.between(Instant.now(), expiresAt).getSeconds());
        response.addHeader(HttpHeaders.SET_COOKIE, build(request, token, seconds));
    }

    public void clear(HttpServletRequest request, HttpServletResponse response) {
        response.addHeader(HttpHeaders.SET_COOKIE, build(request, "", 0));
    }

    private String build(HttpServletRequest request, String value, long maxAgeSeconds) {
        String path = (request.getContextPath() == null ? "" : request.getContextPath()) + "/public/entreprise";
        String cookie = NAME + "=" + value + "; Path=" + path + "; Max-Age=" + maxAgeSeconds + "; HttpOnly; SameSite=Lax";
        return secure ? cookie + "; Secure" : cookie;
    }
}
