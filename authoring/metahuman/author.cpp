// Author a project-specific rig with Epic's DNA writer. This lightweight
// behaviour file is independent of the high-resolution Creator template.
#include <type_traits>
#include <riglogic/RigLogic.h>
#include <cstdint>
#include <cstring>
#include <cmath>
#include <fstream>
#include <iostream>
#include <numeric>
#include <array>
#include <vector>
#include <string>
using u16=std::uint16_t;
using u32=std::uint32_t;
using namespace rl4;
static const char* const controls[]={
 "eyeBlinkL","eyeBlinkR","mouthCornerPullL","mouthCornerPullR","eyeCheekRaiseL","eyeCheekRaiseR",
 "browRaiseInL","browRaiseInR","browRaiseOuterL","browRaiseOuterR","jawOpen","mouthLipsPurseUL",
 "tongueUp","browDownL","eyeLookUpL","eyeLookDownL","eyeLookLeftL","eyeLookRightL",
 "noseNostrilDilateL","noseNostrilDilateR"};
static const char* const correctives[]={"cheekSmileL","cheekSmileR","jawSmileL","jawSmileR","lidLookDownL","lidLookDownR","jawRound","jawInhale"};
static constexpr u16 terms[8][2]={{2,4},{3,5},{2,10},{3,10},{0,15},{1,15},{10,11},{10,18}};
static void behaviour(dna::Writer& w,const Vector3* centers){
 w.setName("Hinako");w.setDBName("Ricewind-19");w.setDBComplexity("mobile");
 w.setMetaData("authoring","Ricewind / custom head and expression rig");
 w.setGender(dna::Gender::female);w.setArchetype(dna::Archetype::other);
 w.setTranslationUnit(dna::TranslationUnit::cm);w.setRotationUnit(dna::RotationUnit::degrees);
 w.setCoordinateSystem({dna::Direction::left,dna::Direction::up,dna::Direction::front});
 w.setLODCount(2);w.setDBMaxLOD(0);
 std::array<u16,28> ids;std::iota(ids.begin(),ids.end(),0);
 float ones[20],zeros[20]={};std::fill_n(ones,20,1.f);
 for(u16 i=0;i<20;i++){
  w.setGUIControlName(i,controls[i]);
  w.setRawControlName(i,("CTRL_expressions."+std::string(controls[i])).c_str());
 }
 w.setGUIToRawInputIndices(ids.data(),20);w.setGUIToRawOutputIndices(ids.data(),20);
 w.setGUIToRawFromValues(zeros,20);w.setGUIToRawToValues(ones,20);
 w.setGUIToRawSlopeValues(ones,20);w.setGUIToRawCutValues(zeros,20);
 u16 rows[16],cols[16];
 for(u16 i=0;i<16;i++){rows[i]=20+i/2;cols[i]=terms[i/2][i%2];}
 w.setPSDCount(8);w.setPSDRowIndices(rows,16);w.setPSDColumnIndices(cols,16);w.setPSDValues(ones,16);
 for(u16 i=0;i<28;i++)w.setBlendShapeChannelName(i,i<20?controls[i]:correctives[i-20]);
 w.setBlendShapeChannelIndices(0,ids.data(),28);
 w.setBlendShapeChannelInputIndices(ids.data(),28);w.setBlendShapeChannelOutputIndices(ids.data(),28);
 const u16 blendLods[]={28,28},empty[]={0,0};
 w.setBlendShapeChannelLODs(blendLods,2);w.setAnimatedMapLODs(empty,2);
 const char* names[]={"FACIAL_C_FacialRoot","FACIAL_C_Jaw","FACIAL_L_Eye","FACIAL_R_Eye"};
 const Vector3 rotations[4]={};
 for(u16 i=0;i<4;i++){
  w.setJointName(i,names[i]);w.setJointTranslationRepresentation(i,dna::TranslationRepresentation::Vector);
  w.setJointRotationRepresentation(i,dna::RotationRepresentation::EulerAngles);w.setJointScaleRepresentation(i,dna::ScaleRepresentation::Vector);
 }
 const u16 parents[4]={};w.setJointHierarchy(parents,4);
 w.setNeutralJointTranslations(centers,4);w.setNeutralJointRotations(rotations,4);
 w.setJointIndices(0,ids.data(),4);
 for(u16 i=0;i<2;i++){w.setLODJointMapping(i,0);w.setLODBlendShapeChannelMapping(i,0);}
 // Euler XYZ rows, degrees. A common binocular direction is followed by
 // distance-dependent vergence in the game, around the measured pivots.
 const u16 in[]={10,14,15,16,17},out[]={12,21,22,30,31},lods[]={5,5},joints[]={1,2,3};
 const float pitch=5.729578f,yaw=9.167325f;
 const float m[]={5,0,0,0,0, 0,-pitch,pitch,0,0, 0,0,0,yaw,-yaw, 0,-pitch,pitch,0,0, 0,0,0,yaw,-yaw};
 w.setJointRowCount(36);w.setJointColumnCount(28);w.setJointGroupInputIndices(0,in,5);
 w.setJointGroupOutputIndices(0,out,5);w.setJointGroupLODs(0,lods,2);w.setJointGroupJointIndices(0,joints,3);w.setJointGroupValues(0,m,25);
}
int main(int argc,char** argv){
 if(argc!=3)return 1;
 Vector3 centers[4]={};std::ifstream file(argv[1],std::ios::binary);
 if(!file.read(reinterpret_cast<char*>(centers),sizeof centers))return 2;
 auto output=makeScoped<FileStream>(argv[2],FileStream::AccessMode::Write,FileStream::OpenMode::Binary);
 auto writer=makeScoped<BinaryStreamWriter>(output.get());
 behaviour(*writer,centers);writer->write();
 if(!sc::Status::isOk()){std::cerr<<sc::Status::get().message;return 3;}
}
