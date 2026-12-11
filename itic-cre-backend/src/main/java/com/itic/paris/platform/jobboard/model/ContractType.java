package com.itic.paris.platform.jobboard.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@NoArgsConstructor
@Table(name = "contract_types")
public class ContractType extends LabeledReferenceEntity {

    /** Code du type « stage » (V72) : c'est lui, et non le libellé renommable, qui reconnaît un stage. */
    public static final String STAGE = "STAGE";

    /**
     * Code stable d'un type de contrat (V72, decision du 10/12/2026), null pour les types sans role particulier. Jamais
     * modifiable depuis l'interface admin : le formulaire ne l'envoie pas (ContractTypeDTO n'a pas ce champ), il n'est
     * jamais mis a jour par Hibernate (updatable = false), et un type qui a un code ne se supprime pas (409).
     */
    @Getter
    @Setter
    @Column(name = "code", length = 32, unique = true, updatable = false)
    private String code;
}
