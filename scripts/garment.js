
import * as THREE from "three";

const comprimentoEsquerda = { value: 1.0 };
const comprimentoDireita = { value: 1.0 };

export function prepararCamisola(mesh) {

    const geometry = mesh.geometry;
    const positions = geometry.attributes.position;
    const skinIndex = geometry.attributes.skinIndex;
    const skinWeight = geometry.attributes.skinWeight;

    if (!mesh.isSkinnedMesh || !skinIndex || !skinWeight) {
        console.error("A camisola não tem os dados do esqueleto.");
        return;
    }

    mesh.updateWorldMatrix(true, false);

    const bones = mesh.skeleton.bones;

    function encontrarOsso(nome) {
        return bones.find(bone =>
            bone.name.toLowerCase().endsWith(nome)
        );
    }

    const mangas = ["l", "r"].map(lado => {

        const ombro = encontrarOsso("upperarm_" + lado);
        const pulso = encontrarOsso("hand_" + lado);

        if (!ombro || !pulso) {
            throw new Error("Ossos da manga não encontrados: " + lado);
        }

        const inicio = ombro.getWorldPosition(new THREE.Vector3());
        const fim = pulso.getWorldPosition(new THREE.Vector3());

        const eixo = fim.clone().sub(inicio);

        return {
            lado,
            inicio,
            eixo: eixo.normalize(),
            valores: new Float32Array(positions.count),
            max: 0
        };
    });

    const ponto = new THREE.Vector3();

    for (let i = 0; i < positions.count; i++) {

        ponto.fromBufferAttribute(positions, i);
        mesh.localToWorld(ponto);

        mangas.forEach(manga => {

            let pesoBraco = 0;

            for (let j = 0; j < 4; j++) {

                const indice = skinIndex.array[i * 4 + j];
                const peso = skinWeight.array[i * 4 + j];
                const nome = bones[indice]?.name.toLowerCase() || "";

                if (
                    nome.endsWith("_" + manga.lado) &&
                    /upperarm|lowerarm|forearm|hand/.test(nome)
                ) {
                    pesoBraco += peso;
                }
            }

            if (pesoBraco < 0.5) return;

            const distancia = ponto.clone()
                .sub(manga.inicio)
                .dot(manga.eixo);

            manga.valores[i] = Math.max(0, distancia);
            manga.max = Math.max(manga.max, distancia);
        });
    }

    const dadosMangas = new Float32Array(positions.count * 2);

    for (let i = 0; i < positions.count; i++) {

        dadosMangas[i * 2] =
            mangas[0].valores[i] / Math.max(mangas[0].max, 0.00001);

        dadosMangas[i * 2 + 1] =
            mangas[1].valores[i] / Math.max(mangas[1].max, 0.00001);
    }

    geometry.setAttribute(
        "sleevePosition",
        new THREE.BufferAttribute(dadosMangas, 2)
    );

    function prepararMaterial(original) {

        const material = original.clone();

        material.side = THREE.DoubleSide;

        material.onBeforeCompile = shader => {

            shader.uniforms.comprimentoEsquerda = comprimentoEsquerda;
            shader.uniforms.comprimentoDireita = comprimentoDireita;

            shader.vertexShader = `
                attribute vec2 sleevePosition;
                varying vec2 vSleevePosition;
            ` + shader.vertexShader;

            shader.vertexShader = shader.vertexShader.replace(
                "#include <begin_vertex>",
                `
                #include <begin_vertex>
                vSleevePosition = sleevePosition;
                `
            );

            shader.fragmentShader = `
                uniform float comprimentoEsquerda;
                uniform float comprimentoDireita;
                varying vec2 vSleevePosition;
            ` + shader.fragmentShader;

            shader.fragmentShader = shader.fragmentShader.replace(
                "#include <clipping_planes_fragment>",
                `
                #include <clipping_planes_fragment>

                if (vSleevePosition.x > comprimentoEsquerda) {
                    discard;
                }

                if (vSleevePosition.y > comprimentoDireita) {
                    discard;
                }
                `
            );
        };

        material.customProgramCacheKey = () => "sleeve-cut-v1";
        material.needsUpdate = true;

        return material;
    }

    mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(prepararMaterial)
        : prepararMaterial(mesh.material);

    console.log("Corte progressivo das mangas preparado!");
}

export function alterarMangaEsquerda(valor) {
    comprimentoEsquerda.value = THREE.MathUtils.clamp(valor, 0.2, 1);
}

export function alterarMangaDireita(valor) {
    comprimentoDireita.value = THREE.MathUtils.clamp(valor, 0.2, 1);
}