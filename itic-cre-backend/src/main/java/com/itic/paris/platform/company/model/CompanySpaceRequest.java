package com.itic.paris.platform.company.model;

import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.auth.model.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

/** Demande d'une entreprise : « Ce profil m'intéresse » (étudiant renseigné) ou « Contactez-nous » (sans étudiant). */
@Getter
@Setter
@Entity
@Table(name = "company_space_requests")
public class CompanySpaceRequest {

    /** CONFIRMED / CANCELLED (lot 15.8) : demande de rendez-vous dont le créneau est confirmé, ou annulée. */
    public enum Status { NEW, HANDLED, CONFIRMED, CANCELLED }

    /** INTEREST : « Ce profil m'intéresse » ou « Contactez-nous » ; MEETING (lot 15.8) : demande de rendez-vous. */
    public enum Kind { INTEREST, MEETING }

    /** Lot 15.8 : format du rendez-vous demandé. */
    public enum MeetingFormat { VISIO, ONSITE }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "program_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private CompanySpaceProgram program;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Student student;

    @Column(nullable = false, length = 150)
    private String company;

    @Column(name = "contact_name", nullable = false, length = 150)
    private String contactName;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(length = 30)
    private String phone;

    @Column(nullable = false, length = 2000)
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.NEW;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    // ─── Lot 15.8 (corrections du 16/12, point 6) : demande de rendez-vous ────────────

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Kind kind = Kind.INTEREST;

    @Enumerated(EnumType.STRING)
    @Column(name = "meeting_format", length = 20)
    private MeetingFormat meetingFormat;

    /** Créneaux proposés par l'entreprise, un par ligne : « 2027-01-06 10:00-12:00 » (1 à 3). */
    @Column(name = "meeting_slots", length = 500)
    private String meetingSlots;

    /** Créneau retenu par le Pôle Entreprises (une ligne de meetingSlots). */
    @Column(name = "confirmed_slot", length = 100)
    private String confirmedSlot;

    @Column(name = "handled_at")
    private Instant handledAt;

    /** Lot 15.2 : fiche de l'entreprise quand la demande vient d'un accès aux profils (sinon null). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "company_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private CompanySpaceCompany companyAccount;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "handled_by_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private User handledBy;
}
