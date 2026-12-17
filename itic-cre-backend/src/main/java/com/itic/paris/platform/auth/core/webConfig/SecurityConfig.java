package com.itic.paris.platform.auth.core.webConfig;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.itic.paris.platform.shared.ratelimit.FixedWindowRateLimiter;
import com.itic.paris.platform.shared.storage.FileAccessFilter;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;
import java.util.Set;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private static final Set<String> PUBLIC_POST_PATHS = Set.of(
            "/auth/login",
            "/auth/register",
            "/auth/refresh-token",
            "/auth/otp/send",
            "/auth/otp/validate",
            "/auth/reset-password",
            "/auth/logout",
            "/public/alumni",
            "/public/email-preferences/unsubscribe",
            "/public/entreprise/demandes",
            // Lot 15.2 : formulaire d'accès, ouverture du lien reçu par e-mail, oubli de l'accès sur ce navigateur.
            "/public/entreprise/acces",
            "/public/entreprise/acces/ouvrir",
            "/public/entreprise/acces/quitter",
            // Lot 15.3 : « Proposer une offre à ce candidat » (le cookie d'accès est vérifié par le service).
            "/public/entreprise/offres",
            // Lot 15.6 : dépôt d'offre direct (cookie d'accès vérifié par le service) et suggestions de formations.
            "/public/entreprise/offres/deposer",
            "/public/entreprise/offres/suggestions",
            "/public/entreprise/acces/renvoyer",
            // Lot 15.7 : inscription au Forum alternance (formulaire public, champ piège et limites côté service).
            "/public/entreprise/forum/inscriptions",
            // Lot 15.8 : « Ce profil m'intéresse » à deux onglets (cookie d'accès vérifié par le service).
            "/public/entreprise/rendez-vous",
            "/public/entreprise/messages-etudiant",
            // Lot 15.9 : ouverture du GitHub ou du portfolio d'un talent (cookie d'accès vérifié par le service).
            "/public/entreprise/liens"
    );

    private static final Set<String> PUBLIC_DOC_PREFIXES = Set.of(
            "/swagger-ui",
            "/v3/api-docs",
            "/swagger-ui.html"
    );

    private final JWTAuthProvider jwtAuthProvider;
    private final ICloudStorage cloudStorage;
    private final FixedWindowRateLimiter rateLimiter;
    private final ObjectMapper objectMapper;

    @Value("${app.cors.allowed-origins}")
    private String allowedOrigins;

    @Value("${app.rate-limit.auth.enabled:true}")
    private boolean authRateLimitEnabled;

    public SecurityConfig(JWTAuthProvider jwtAuthProvider, ICloudStorage cloudStorage,
                          FixedWindowRateLimiter rateLimiter, ObjectMapper objectMapper) {
        this.jwtAuthProvider = jwtAuthProvider;
        this.cloudStorage = cloudStorage;
        this.rateLimiter = rateLimiter;
        this.objectMapper = objectMapper;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(Arrays.asList(allowedOrigins.split(",")));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);
        // Lus par l'assistant de CV en dev (front et API sur des origines differentes).
        config.setExposedHeaders(List.of("X-Page-Count", "Content-Disposition"));

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    static boolean isPublicAuthRequest(HttpServletRequest request) {
        String path = servletPath(request);
        if (PUBLIC_POST_PATHS.contains(path)) {
            return true;
        }
        if (HttpMethod.GET.matches(request.getMethod()) && path.startsWith("/auth/roles")) {
            return true;
        }
        if (path.startsWith("/files/public/")) {
            return true;
        }
        if (HttpMethod.GET.matches(request.getMethod()) && path.startsWith("/public/entreprise/")) {
            return true;
        }
        // Lot 15.6 : page « Mes offres » — modification (PUT) et « Poste pourvu » (POST), id dans le chemin.
        if ((HttpMethod.PUT.matches(request.getMethod()) || HttpMethod.POST.matches(request.getMethod()))
                && path.startsWith("/public/entreprise/mes-offres/")) {
            return true;
        }
        if (HttpMethod.GET.matches(request.getMethod()) && path.equals("/public/config")) {
            return true;
        }
        if (path.startsWith("/actuator/health") || path.startsWith("/actuator/info")) {
            return true;
        }
        if ("/error".equals(path)) {
            return true;
        }
        return PUBLIC_DOC_PREFIXES.stream().anyMatch(path::startsWith);
    }

    public static String servletPath(HttpServletRequest request) {
        String path = request.getRequestURI();
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isEmpty() && path.startsWith(contextPath)) {
            path = path.substring(contextPath.length());
        }
        return path;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, CorsConfigurationSource corsConfigurationSource)
            throws Exception {
        http.cors(cors -> cors.configurationSource(corsConfigurationSource))
                .csrf(AbstractHttpConfigurer::disable)
                .addFilterBefore(new JwAuthFilter(jwtAuthProvider), BasicAuthenticationFilter.class)
                .addFilterBefore(new AuthRateLimitFilter(rateLimiter, objectMapper, authRateLimitEnabled), JwAuthFilter.class)
                .addFilterAfter(new FileAccessFilter(cloudStorage), JwAuthFilter.class)
                .addFilterAfter(new MustChangePasswordFilter(), FileAccessFilter.class)
                .sessionManagement(customizer -> customizer.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(HttpStatus.UNAUTHORIZED.value());
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.getWriter().write(
                                    "{\"messageKey\":\"TOKEN_MISSING\",\"message\":\"Authentication required\"," +
                                    "\"statusCode\":401,\"data\":null}");
                        }))
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**", "/error").permitAll()
                        .requestMatchers(HttpMethod.GET, "/health", "/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                        .requestMatchers("/files/public/**").permitAll()
                        .requestMatchers(HttpMethod.POST, PUBLIC_POST_PATHS.toArray(String[]::new)).permitAll()
                        .requestMatchers(HttpMethod.GET, "/auth/roles/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/promotions", "/promotions/**").permitAll()
                        // Espace entreprise : annuaire, pages des formations et CV par lien signé, sans connexion.
                        .requestMatchers(HttpMethod.GET, "/public/entreprise/**").permitAll()
                        // Lot 15.6 : « Mes offres » (le service exige le cookie d'accès, pas un compte).
                        .requestMatchers(HttpMethod.PUT, "/public/entreprise/mes-offres/*").permitAll()
                        .requestMatchers(HttpMethod.POST, "/public/entreprise/mes-offres/*/pourvu").permitAll()
                        .requestMatchers(HttpMethod.GET, "/public/config").permitAll()
                        .anyRequest().authenticated())
                .logout(logout -> logout.disable());

        return http.build();
    }
}
